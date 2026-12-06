// Vybelog — aviso por e-mail de mensagens esperando resposta.
//
// Chamada pelo banco uma vez por dia (pg_cron → avisos_mensagens_disparar → pg_net) com o cabeçalho
// x-avisos-secret. Pede a lista (avisos_mensagens_candidatos: regras e limites ficam no SQL), manda um
// e-mail discreto pelo Resend e registra o envio (avisos_mensagens_registrar), para não repetir.
// POST ?dry=1 só conta quem receberia, sem enviar.
//
// Segredos (Supabase > Edge Functions > Secrets): AVISOS_SECRET, RESEND_API_KEY e EMAIL_OPTOUT_SECRET
// (o mesmo da função `descadastrar`, que valida o link de saída).
import { createClient } from 'npm:@supabase/supabase-js@2';
import { emailDoAviso } from './texto.ts';

interface Candidato { user_id: string; email: string; nome: string; conversas: number; pedidos: number; ultima: string }

const LIMITE_MS = 50_000;
const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

async function linkDeSaida(email: string, segredo: string, base: string) {
  const chave = await crypto.subtle.importKey('raw', new TextEncoder().encode(segredo), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const t = hex(await crypto.subtle.sign('HMAC', chave, new TextEncoder().encode(email)));
  return `${base}/functions/v1/descadastrar?e=${encodeURIComponent(email)}&t=${t}`;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Método não permitido', { status: 405 });
  const segredo = Deno.env.get('AVISOS_SECRET');
  if (!segredo || req.headers.get('x-avisos-secret') !== segredo) return new Response('Não autorizado', { status: 401 });

  const base = Deno.env.get('SUPABASE_URL')!;
  const banco = createClient(base, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const { data, error } = await banco.rpc('avisos_mensagens_candidatos', { p_limit: 80 });
  if (error) return Response.json({ erro: error.message }, { status: 500 });
  const lista = (data ?? []) as Candidato[];

  if (new URL(req.url).searchParams.get('dry') === '1') {
    return Response.json({ receberiam: lista.length, conversas: lista.reduce((s, c) => s + c.conversas, 0), pedidos: lista.reduce((s, c) => s + c.pedidos, 0) });
  }

  const resend = Deno.env.get('RESEND_API_KEY'), optout = Deno.env.get('EMAIL_OPTOUT_SECRET');
  if (!resend || !optout) return Response.json({ erro: 'RESEND_API_KEY / EMAIL_OPTOUT_SECRET não configurados' }, { status: 500 });

  const inicio = Date.now();
  let enviados = 0, falhas = 0;
  for (const c of lista) {
    if (Date.now() - inicio > LIMITE_MS) break;
    const sair = await linkDeSaida(c.email, optout, base);
    const m = emailDoAviso({ nome: c.nome, conversas: c.conversas, pedidos: c.pedidos, sair });
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${resend}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: 'Vybelog <nao-responda@vybelog.com.br>', to: [c.email], subject: m.assunto, html: m.html, text: m.texto,
        headers: { 'List-Unsubscribe': `<${sair}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
      }),
    });
    if (r.ok) {
      enviados++;
      const { error: erroRegistro } = await banco.rpc('avisos_mensagens_registrar', { p_user: c.user_id, p_ate: c.ultima });
      if (erroRegistro) {
        // sem o registro, a mesma pessoa receberia o aviso de novo amanhã: para o lote
        console.error('avisos-mensagens: registro', erroRegistro.message);
        return Response.json({ candidatos: lista.length, enviados, falhas, erro: erroRegistro.message }, { status: 500 });
      }
    } else {
      falhas++;
      console.error('avisos-mensagens: Resend', r.status, (await r.text()).slice(0, 200));
      if (r.status === 429) break; // limite diário do Resend: o resto fica para amanhã
    }
  }
  return Response.json({ candidatos: lista.length, enviados, falhas });
});
