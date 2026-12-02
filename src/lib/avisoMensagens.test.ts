// Testes do texto do aviso de mensagens por e-mail (node --test via tsx): npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emailDoAviso } from '../../supabase/functions/avisos-mensagens/texto.ts';

const sair = 'https://x.supabase.co/functions/v1/descadastrar?e=a%40b.com&t=abc';

test('assunto neutro e discreto: nada de nomes nem conteúdo', () => {
  const e = emailDoAviso({ nome: 'Ana', conversas: 2, pedidos: 1, sair });
  assert.equal(e.assunto, 'Você tem novidades no Vybelog');
  assert.ok(!/mensagem de|enviou|disse/i.test(e.html + e.texto));
});

test('conta conversas e pedidos no singular e no plural', () => {
  const um = emailDoAviso({ nome: 'Ana', conversas: 1, pedidos: 1, sair });
  assert.match(um.texto, /1 conversa esperando sua resposta/);
  assert.match(um.texto, /1 pessoa quer conversar com você/);
  const varios = emailDoAviso({ nome: 'Ana', conversas: 3, pedidos: 2, sair });
  assert.match(varios.texto, /3 conversas esperando sua resposta/);
  assert.match(varios.texto, /2 pessoas querem conversar com você/);
});

test('omite a linha que não tem nada', () => {
  const e = emailDoAviso({ nome: 'Ana', conversas: 0, pedidos: 2, sair });
  assert.ok(!/conversa(s)? esperando/.test(e.texto));
});

test('leva às mensagens e traz o link de descadastro', () => {
  const e = emailDoAviso({ nome: 'Ana', conversas: 1, pedidos: 0, sair });
  assert.ok(e.html.includes('https://vybelog.com.br/mensagens'));
  assert.ok(e.html.includes(sair.replace(/&/g, '&amp;')));
  assert.ok(e.texto.includes(sair));
});

test('escapa o nome no HTML e usa um cumprimento padrão sem nome', () => {
  assert.ok(!emailDoAviso({ nome: '<b>x</b>', conversas: 1, pedidos: 0, sair }).html.includes('<b>x</b>'));
  assert.match(emailDoAviso({ nome: '', conversas: 1, pedidos: 0, sair }).texto, /^Oi!/);
});
