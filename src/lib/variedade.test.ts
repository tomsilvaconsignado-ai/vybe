// npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { espalharAutores } from './variedade';

const ordem = (s: string) => espalharAutores([...s], c => c).join('');

test('no máximo 2 seguidas do mesmo autor', () => {
  assert.equal(ordem('AAAB'), 'AABA');
  assert.equal(ordem('AAAABBC'), 'AABAABC');
});

test('lista já variada não muda', () => {
  assert.equal(ordem('ABABCC'), 'ABABCC');
});

test('sem outro autor no fim, mantém a ordem e não perde itens', () => {
  assert.equal(ordem('AAAA'), 'AAAA');
  assert.equal(ordem('BAAAA'), 'BAAAA');
  assert.equal(ordem(''), '');
});
