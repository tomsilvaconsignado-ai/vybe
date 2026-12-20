import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pedidosFiltradosEfetivo } from './pedidos';

test('casais e mulheres começam filtrando; homens não', () => {
  assert.equal(pedidosFiltradosEfetivo({ profileType: 'couple', pedidosFiltrados: null }), true);
  assert.equal(pedidosFiltradosEfetivo({ profileType: 'single_female', pedidosFiltrados: undefined }), true);
  assert.equal(pedidosFiltradosEfetivo({ profileType: 'single_male', pedidosFiltrados: null }), false);
});

test('a escolha da pessoa vale sobre o padrão', () => {
  assert.equal(pedidosFiltradosEfetivo({ profileType: 'couple', pedidosFiltrados: false }), false);
  assert.equal(pedidosFiltradosEfetivo({ profileType: 'single_male', pedidosFiltrados: true }), true);
});
