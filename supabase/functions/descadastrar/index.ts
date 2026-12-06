// Descadastro dos e-mails de comunicados do Vybelog.
// Link: /functions/v1/descadastrar?e=<email>&t=<hmac-sha256(email) em hex>
// A assinatura usa o segredo EMAIL_OPTOUT_SECRET, o mesmo usado ao gerar os e-mails.
//
// Abrir o link (GET) não grava nada: programas de e-mail abrem links sozinhos (checagem de vírus) e
// descadastravam a pessoa sem ela clicar. O GET leva à página vybelog.com.br/sair-da-lista.html, cujo botão
// volta aqui por POST. O envio de um clique do próprio programa de e-mail (List-Unsubscribe-Post) também é POST.
// O Supabase entrega HTML das funções como texto puro, por isso as telas ficam no site.
import { createClient } from 'npm:@supabase/supabase-js@2';

const PAGINA = 'https://vybelog.com.br/sair-da-lista.html';
const ir = (query: string) => new Response(null, { status: 303, headers: { Location: `${PAGINA}?${query}` } });
const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const email = (url.searchParams.get('e') || '').trim().toLowerCase();
  const token = (url.searchParams.get('t') || '').trim().toLowerCase();
  const segredo = Deno.env.get('EMAIL_OPTOUT_SECRET') || '';
  if (!email || !token || !segredo) return ir('erro=link');

  const chave = await crypto.subtle.importKey('raw', new TextEncoder().encode(segredo), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const esperado = hex(await crypto.subtle.sign('HMAC', chave, new TextEncoder().encode(email)));
  if (esperado !== token) return ir('erro=link');

  if (req.method !== 'POST') return ir(url.search.slice(1));
  const doBotao = (await req.text()).includes('confirmar=1');

  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { error } = await supabase.from('email_descadastros').upsert({ email }, { onConflict: 'email' });
  if (error) return doBotao ? ir('erro=servidor') : new Response('erro', { status: 500 });
  return doBotao ? ir('ok=1') : new Response('ok');
});
