// Testes do contador de pendências do direct (node --test via tsx): npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contarPendencias } from './pendencias';

const eu = 'eu';
const conv = (o: Partial<{ unreadCount: number; isPendingRequest: boolean; createdBy: string }>) =>
  ({ unreadCount: 0, isPendingRequest: false, createdBy: eu, ...o });

test('soma conversas não lidas e pedidos recebidos', () => {
  const r = contarPendencias([
    conv({ unreadCount: 1, createdBy: 'outro' }),
    conv({ unreadCount: 1 }),
    conv({ isPendingRequest: true, createdBy: 'outro' }),
    conv({ isPendingRequest: true, createdBy: 'outra' }),
  ], eu);
  assert.deepEqual(r, { naoLidas: 2, pedidos: 2, total: 4 });
});

test('pedido recebido conta mesmo depois de aberto, e não é contado duas vezes', () => {
  const r = contarPendencias([conv({ isPendingRequest: true, createdBy: 'outro', unreadCount: 1 })], eu);
  assert.deepEqual(r, { naoLidas: 0, pedidos: 1, total: 1 });
});

test('pedido que eu enviei não é pendência minha', () => {
  const r = contarPendencias([conv({ isPendingRequest: true, createdBy: eu })], eu);
  assert.deepEqual(r, { naoLidas: 0, pedidos: 0, total: 0 });
});

test('lista vazia ou inválida não quebra', () => {
  assert.deepEqual(contarPendencias([], eu), { naoLidas: 0, pedidos: 0, total: 0 });
  assert.deepEqual(contarPendencias(undefined as never, eu), { naoLidas: 0, pedidos: 0, total: 0 });
});
