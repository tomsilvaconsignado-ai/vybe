import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parceirosValidos } from './aoVivo';

test('lê a lista guardada como texto e ignora itens inválidos', () => {
  const texto = JSON.stringify([
    { id: 'a', nome: 'A', descricao: 'x', url: 'https://a.com/' },
    { id: 'b', nome: 'B', descricao: 'y', url: 'http://inseguro.com/' },
    { id: 'c', nome: 'C', url: 'javascript:alert(1)' },
    { nome: 'sem id', url: 'https://d.com/' }
  ]);
  assert.deepEqual(parceirosValidos(texto), [{ id: 'a', nome: 'A', descricao: 'x', url: 'https://a.com/' }]);
});

test('texto quebrado ou vazio vira lista vazia', () => {
  assert.deepEqual(parceirosValidos('{quebrado'), []);
  assert.deepEqual(parceirosValidos(null), []);
  assert.deepEqual(parceirosValidos('{"id":"x"}'), []);
});
