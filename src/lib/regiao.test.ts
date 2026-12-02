// Testes da proximidade de comunidades (node --test via tsx): npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pertoDeMim, ordenarPorRegiao } from './regiao';

test('reconhece a cidade no nome, sem ligar para acento e maiúsculas', () => {
  assert.equal(pertoDeMim('Point de Encontro Aracaju SE', 'Aracaju', 'SE'), 'cidade');
  assert.equal(pertoDeMim('Casais de sao paulo', 'São Paulo', 'SP'), 'cidade');
});

test('reconhece o estado pela sigla em maiúsculas ou pelo nome', () => {
  assert.equal(pertoDeMim('Encontros em Itabaiana - SE', 'Aracaju', 'SE'), 'estado');
  assert.equal(pertoDeMim('Galera de Sergipe', 'Aracaju', 'SE'), 'estado');
  assert.equal(pertoDeMim('Festas no Ceará', 'Fortaleza', 'Ceará'), 'estado');
});

test('não confunde palavras comuns com siglas ou estados', () => {
  assert.equal(pertoDeMim('Dúvidas: se você é iniciante, entre', 'Aracaju', 'SE'), null);
  assert.equal(pertoDeMim('Dicas para casais', 'Belém', 'PA'), null);
  assert.equal(pertoDeMim('Conexões a três', '', ''), null);
});

test('ordena cidade, depois estado, depois o resto, mantendo a ordem original', () => {
  const lista = [
    { id: 'a', name: 'Casais Liberais de São Paulo', description: '' },
    { id: 'b', name: 'Iniciantes', description: 'para quem está começando' },
    { id: 'c', name: 'Point de Encontro Aracaju SE', description: '' },
    { id: 'd', name: 'Noites de Sergipe', description: '' },
  ];
  const r = ordenarPorRegiao(lista, 'Aracaju', 'SE');
  assert.deepEqual(r.map((x) => [x.id, x.perto]), [['c', 'cidade'], ['d', 'estado'], ['a', null], ['b', null]]);
});
