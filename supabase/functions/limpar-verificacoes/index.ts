// Vybelog — limpeza diária de arquivos.
//
// Chamada pelo banco uma vez por dia (pg_cron → idade_limpeza_disparar → pg_net) com o cabeçalho
// x-avisos-secret (o mesmo segredo do aviso de mensagens). Faz duas limpezas:
// 1. Verificação de idade: apaga do bucket privado `verificacao-idade` as fotos de pedidos já decididos
//    e de pedidos esquecidos há mais de 30 dias (esses viram "expirada"). Só o status fica guardado.
// 2. Mídia apagada (setup.sql seção 34): fotos e vídeos de publicações e stories apagados, e de stories
//    vencidos há mais de 1 dia, saem do bucket público `public-media`, com a versão leve do feed e a capa
//    do vídeo. Arquivo cujo link ainda aparece em outra linha fica.
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

interface Pedido { id: string; doc_path: string; selfie_path: string }
interface NaFila { caminho: string; em_uso: boolean }

async function limparVerificacoes(banco: SupabaseClient) {
  const { data, error } = await banco.rpc('idade_para_apagar', { p_limit: 200 });
  if (error) throw error;
  const lista = (data ?? []) as Pedido[];
  if (lista.length === 0) return 0;
  const { error: erroArquivos } = await banco.storage.from('verificacao-idade').remove(lista.flatMap((p) => [p.doc_path, p.selfie_path]));
  if (erroArquivos) throw erroArquivos;
  const { error: erroMarcar } = await banco.rpc('idade_marcar_apagadas', { p_ids: lista.map((p) => p.id) });
  if (erroMarcar) throw erroMarcar;
  return lista.length;
}

// Arquivo principal + os que o app cria ao lado dele (src/lib/media.ts e src/lib/videoPoster.ts)
function comDerivados(caminho: string) {
  let c = caminho;
  try { c = decodeURIComponent(caminho); } catch { /* fica como veio */ }
  const extras = [];
  if (/\.v2\.jpg$/i.test(c)) extras.push(c.replace(/\.v2\.jpg$/i, '.v2.feed.jpg'));
  if (/\.(mp4|mov|webm)$/i.test(c)) extras.push(c.replace(/\.(mp4|mov|webm)$/i, '.poster.jpg'));
  return [c, ...extras];
}

async function limparMidia(banco: SupabaseClient) {
  const { error: erroVencidos } = await banco.rpc('midia_stories_vencidos');
  if (erroVencidos) throw erroVencidos;
  const { data, error } = await banco.rpc('midia_para_apagar_lote', { p_limit: 300 });
  if (error) throw error;
  const fila = (data ?? []) as NaFila[];
  if (fila.length === 0) return 0;
  const livres = fila.filter((m) => !m.em_uso).flatMap((m) => comDerivados(m.caminho));
  if (livres.length) {
    const { error: erroArquivos } = await banco.storage.from('public-media').remove(livres);
    if (erroArquivos) throw erroArquivos;
  }
  const { error: erroFila } = await banco.rpc('midia_apagada', { p_caminhos: fila.map((m) => m.caminho) });
  if (erroFila) throw erroFila;
  return fila.filter((m) => !m.em_uso).length;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Método não permitido', { status: 405 });
  const segredo = Deno.env.get('AVISOS_SECRET');
  if (!segredo || req.headers.get('x-avisos-secret') !== segredo) return new Response('Não autorizado', { status: 401 });

  const banco = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const resultado: Record<string, number | string> = {};
  // uma limpeza falhar não impede a outra
  try { resultado.apagados = await limparVerificacoes(banco); } catch (e) { resultado.erro_verificacoes = (e as Error).message; }
  try { resultado.midia_apagada = await limparMidia(banco); } catch (e) { resultado.erro_midia = (e as Error).message; }
  const falhou = 'erro_verificacoes' in resultado || 'erro_midia' in resultado;
  return Response.json(resultado, { status: falhou ? 500 : 200 });
});
