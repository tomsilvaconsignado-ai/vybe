import { test } from 'node:test';
import assert from 'node:assert/strict';
import { idadeEm, datasConferem, caminhoDaFoto, resumoDaTriagem, textoDoStatus } from './idade';

const hoje = new Date('2026-12-04T12:00:00');

test('idade conta o aniversário só quando ele já passou', () => {
  assert.equal(idadeEm('2008-12-04', hoje), 18);
  assert.equal(idadeEm('2008-12-05', hoje), 17);
  assert.equal(idadeEm('1995-05-10', hoje), 31);
});

test('datas do documento e do cadastro: iguais conferem, diferentes avisam, sem cadastro não compara', () => {
  assert.equal(datasConferem('1995-05-10', '1995-05-10'), true);
  assert.equal(datasConferem('1995-05-10', '1996-05-10'), false);
  assert.equal(datasConferem('1995-05-10', null), null);
});

test('foto vai para a pasta da pessoa, com nome único e a extensão certa', () => {
  const a = caminhoDaFoto('u1', 'documento', 'image/jpeg');
  const b = caminhoDaFoto('u1', 'documento', 'image/jpeg');
  assert.match(a, /^u1\/documento-[\w-]+\.jpg$/);
  assert.notEqual(a, b);
  assert.match(caminhoDaFoto('u1', 'selfie', 'image/webp'), /^u1\/selfie-[\w-]+\.webp$/);
});

test('resumo da triagem automática em português, sem decidir nada', () => {
  assert.deepEqual(resumoDaTriagem({}), ['Checagem automática não rodou neste aparelho.']);
  const r = resumoDaTriagem({ rostosDoc: 1, rostosSelfie: 1, semelhanca: 0.62, idadeEstimada: 29, vivo: true });
  assert.ok(r.some(l => l.includes('62%')));
  assert.ok(r.some(l => l.includes('29')));
  const ruim = resumoDaTriagem({ rostosDoc: 0, rostosSelfie: 2 });
  assert.ok(ruim.some(l => l.includes('nenhum rosto no documento')));
  assert.ok(ruim.some(l => l.includes('2 rostos na selfie')));
});

test('status em linguagem simples', () => {
  assert.equal(textoDoStatus(null).titulo, 'Idade não verificada');
  assert.equal(textoDoStatus({ status: 'pendente' }).titulo, 'Em análise');
  assert.equal(textoDoStatus({ status: 'aprovada' }).titulo, 'Idade verificada');
  assert.match(textoDoStatus({ status: 'recusada', motivo: 'Foto borrada' }).texto, /Foto borrada/);
  assert.equal(textoDoStatus({ status: 'expirada' }).titulo, 'Pedido expirado');
});
