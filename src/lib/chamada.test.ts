import { test } from 'node:test';
import assert from 'node:assert/strict';
import { duracaoDaChamada, servidoresIce, textoDoFim, tocouDemais } from './chamada';

test('duração no formato do relógio', () => {
  assert.equal(duracaoDaChamada(0), '0:00');
  assert.equal(duracaoDaChamada(65), '1:05');
  assert.equal(duracaoDaChamada(3723), '1:02:03');
});

test('a chamada para de tocar depois de 45 segundos', () => {
  const inicio = '2026-12-04T12:00:00Z';
  assert.equal(tocouDemais(inicio, new Date('2026-12-04T12:00:44Z')), false);
  assert.equal(tocouDemais(inicio, new Date('2026-12-04T12:00:46Z')), true);
});

test('servidores de rede: STUN gratuito sempre; TURN só quando configurado', () => {
  const sem = servidoresIce({});
  assert.ok(sem.length >= 1 && sem.every(s => String(s.urls).startsWith('stun:')));
  const com = servidoresIce({ VITE_TURN_URL: 'turn:x.com:3478', VITE_TURN_USER: 'u', VITE_TURN_PASS: 'p' });
  assert.deepEqual(com.at(-1), { urls: 'turn:x.com:3478', username: 'u', credential: 'p' });
  assert.equal(servidoresIce({ VITE_TURN_URL: 'turn:x.com:3478' }).length, sem.length);
});

test('mensagem de fim em linguagem simples', () => {
  assert.equal(textoDoFim('recusada', true), 'Chamada recusada');
  assert.equal(textoDoFim('perdida', true), 'Não atendeu');
  assert.equal(textoDoFim('perdida', false), 'Chamada perdida');
  assert.equal(textoDoFim('encerrada', false), 'Chamada encerrada');
  assert.equal(textoDoFim('falhou', true), 'Não foi possível conectar. A rede de um dos dois bloqueou a conexão direta.');
});
