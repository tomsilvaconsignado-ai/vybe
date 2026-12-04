// Vybelog — limpeza diária das fotos da verificação de idade.
//
// Chamada pelo banco uma vez por dia (pg_cron → idade_limpeza_disparar → pg_net) com o cabeçalho
// x-avisos-secret (o mesmo segredo do aviso de mensagens). Apaga do bucket privado `verificacao-idade`
// as fotos de pedidos já decididos que ficaram para trás e de pedidos esquecidos há mais de 30 dias
// (esses viram "expirada"). Só o status do pedido fica guardado.
import { createClient } from 'npm:@supabase/supabase-js@2';

interface Pedido { id: string; doc_path: string; selfie_path: string }

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Método não permitido', { status: 405 });
  const segredo = Deno.env.get('AVISOS_SECRET');
  if (!segredo || req.headers.get('x-avisos-secret') !== segredo) return new Response('Não autorizado', { status: 401 });

  const banco = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const { data, error } = await banco.rpc('idade_para_apagar', { p_limit: 200 });
  if (error) return Response.json({ erro: error.message }, { status: 500 });
  const lista = (data ?? []) as Pedido[];
  if (lista.length === 0) return Response.json({ apagados: 0 });

  const caminhos = lista.flatMap((p) => [p.doc_path, p.selfie_path]);
  const { error: erroArquivos } = await banco.storage.from('verificacao-idade').remove(caminhos);
  if (erroArquivos) return Response.json({ erro: erroArquivos.message }, { status: 500 });

  const { error: erroMarcar } = await banco.rpc('idade_marcar_apagadas', { p_ids: lista.map((p) => p.id) });
  if (erroMarcar) return Response.json({ erro: erroMarcar.message }, { status: 500 });
  return Response.json({ apagados: lista.length });
});
