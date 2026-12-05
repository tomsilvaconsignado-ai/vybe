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

import { campanhaDoLink, salasValidas, enderecoDasSalas } from './aoVivo';

test('código de afiliado sai do link salvo', () => {
  assert.equal(campanhaDoLink('https://chaturbate.com/in/?tour=LQps&campaign=sYKH3&track=vybelog&room=x'), 'sYKH3');
  assert.equal(campanhaDoLink('https://chaturbate.com/'), null);
  assert.equal(campanhaDoLink('https://chaturbate.com/in/?campaign=a"b'), null);
});

test('salas: só endereços seguros do Chaturbate, link com a etiqueta vybelog', () => {
  const r = salasValidas({ results: [
    { username: 'ana', display_name: 'Ana', gender: 'f', num_users: 120, country: 'BR', image_url: 'https://thumb.live.mmcdn.com/ri/ana.jpg', chat_room_url_revshare: 'https://chaturbate.com/in/?tour=LQps&campaign=sYKH3&track=default&room=ana' },
    { username: 'mal', image_url: 'javascript:x', chat_room_url_revshare: 'https://chaturbate.com/in/?room=mal' },
    { username: 'fora', image_url: 'https://thumb.live.mmcdn.com/ri/f.jpg', chat_room_url_revshare: 'https://outro.com/x' }
  ] });
  assert.equal(r.length, 1);
  assert.deepEqual(r[0], { usuario: 'ana', nome: 'Ana', genero: 'f', espectadores: 120, pais: 'BR', imagem: 'https://thumb.live.mmcdn.com/ri/ana.jpg', link: 'https://chaturbate.com/in/?tour=LQps&campaign=sYKH3&track=vybelog&room=ana' });
  assert.deepEqual(salasValidas('lixo'), []);
});

test('endereço da lista com filtros', () => {
  const u = new URL(enderecoDasSalas('sYKH3', { genero: 'c', sulAmerica: true, pagina: 2, porPagina: 24 }));
  assert.equal(u.searchParams.get('wm'), 'sYKH3');
  assert.equal(u.searchParams.get('client_ip'), 'request_ip');
  assert.equal(u.searchParams.get('gender'), 'c');
  assert.equal(u.searchParams.get('region'), 'southamerica');
  assert.equal(u.searchParams.get('offset'), '48');
  assert.equal(new URL(enderecoDasSalas('x', { genero: null, sulAmerica: false, pagina: 0, porPagina: 24 })).searchParams.has('gender'), false);
});

import { distribuirSalas, posicoesAoVivo } from './aoVivo';

test('no máximo 6 salas, revezando entre as faixas', () => {
  const salas = [1, 2, 3, 4, 5, 6, 7, 8];
  assert.deepEqual(distribuirSalas(salas, 3, 6), [[1, 4], [2, 5], [3, 6]]);
  assert.deepEqual(distribuirSalas([1, 2], 3, 6), [[1], [2], []]);
  assert.deepEqual(distribuirSalas([], 3, 6), [[], [], []]);
});

test('salas entram depois do 1º e do 4º perfil, sem passar do fim da faixa', () => {
  assert.deepEqual(posicoesAoVivo(10, 2), [1, 4]);
  assert.deepEqual(posicoesAoVivo(3, 2), [1, 3]);
  assert.deepEqual(posicoesAoVivo(1, 2), [1, 1]);
  assert.deepEqual(posicoesAoVivo(10, 1), [1]);
});
