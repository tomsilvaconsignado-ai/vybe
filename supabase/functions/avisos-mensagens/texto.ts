// Texto do aviso "você tem mensagens esperando". Discreto de propósito: o Vybelog é +18, então o
// e-mail não mostra quem escreveu nem o conteúdo, e o assunto é neutro.
// Sem dependências (roda no Deno da Edge Function e nos testes do app).

const SITE = 'https://vybelog.com.br/mensagens';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function emailDoAviso(o: { nome: string; conversas: number; pedidos: number; sair: string }) {
  const nome = (o.nome || '').trim().split(/\s+/)[0] ?? '';
  const linhas: string[] = [];
  if (o.conversas > 0) linhas.push(`${o.conversas} ${o.conversas === 1 ? 'conversa esperando' : 'conversas esperando'} sua resposta`);
  if (o.pedidos > 0) linhas.push(o.pedidos === 1 ? '1 pessoa quer conversar com você' : `${o.pedidos} pessoas querem conversar com você`);

  const assunto = 'Você tem novidades no Vybelog';
  const oi = nome ? `Oi, ${nome}!` : 'Oi!';
  const texto = `${oi}

Enquanto você esteve fora, chegou coisa nova no seu direct:
${linhas.map((l) => `- ${l}`).join('\n')}

Quem responde rápido tem mais chance de a conversa continuar.

Abrir minhas mensagens: ${SITE}

Equipe Vybelog

Não quer mais receber estes avisos? ${o.sair}`;

  const item = (l: string) => `<tr><td style="padding:6px 0;font-size:16px;color:#f4f4f5">&#8226;&nbsp; ${esc(l)}</td></tr>`;
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${assunto}</title></head>
<body style="margin:0;padding:0;background:#08060c;font-family:Arial,Helvetica,sans-serif">
<div style="display:none;max-height:0;overflow:hidden">Tem gente esperando sua resposta no direct.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#08060c"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="width:100%;max-width:560px;background:#110c1c;border:1px solid #3b1f5e;border-radius:20px">
<tr><td style="padding:28px 28px 8px;font-size:22px;font-weight:900;letter-spacing:2px;color:#f2a5b8">Vybelog</td></tr>
<tr><td style="padding:8px 28px 0">
<p style="margin:0 0 14px;font-size:20px;font-weight:bold;color:#ffffff">${esc(oi)}</p>
<p style="margin:0 0 10px;font-size:16px;line-height:1.6;color:#e4e4e7">Enquanto você esteve fora, chegou coisa nova no seu direct:</p>
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 16px">${linhas.map(item).join('')}</table>
<p style="margin:0 0 22px;font-size:15px;line-height:1.6;color:#a1a1aa">Quem responde rápido tem mais chance de a conversa continuar.</p>
</td></tr>
<tr><td align="center" style="padding:0 28px 28px">
<a href="${SITE}" style="display:inline-block;background:linear-gradient(90deg,#a855f7,#ec4899);color:#ffffff;font-weight:bold;font-size:17px;text-decoration:none;padding:14px 36px;border-radius:40px">Abrir minhas mensagens</a>
</td></tr>
<tr><td style="padding:16px 28px 24px;border-top:1px solid #2a1a44;font-size:12px;line-height:1.5;color:#8b8b98">
Por discrição, este aviso não mostra quem escreveu nem o que foi dito.<br>
Não quer mais receber estes avisos? <a href="${esc(o.sair)}" style="color:#c4b5fd">Clique aqui</a>.
</td></tr>
</table></td></tr></table></body></html>`;
  return { assunto, html, texto };
}
