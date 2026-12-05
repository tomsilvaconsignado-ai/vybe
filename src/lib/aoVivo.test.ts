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
  assert.deepEqual(r[0], { parceiro: 'chaturbate', usuario: 'ana', nome: 'Ana', genero: 'f', espectadores: 120, pais: 'BR', imagem: 'https://thumb.live.mmcdn.com/ri/ana.jpg', link: 'https://chaturbate.com/in/?tour=LQps&campaign=sYKH3&track=vybelog&room=ana' });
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

import { afiliadoDoLink, salasCam4, enderecoCam4, imagemDaSala, intercalar } from './aoVivo';

test('CAM4: número de afiliado sai do link salvo', () => {
  assert.equal(afiliadoDoLink('https://offers.cam4tracking.com/aff_c?offer_id=278&aff_id=12693&aff_sub=vybelog'), '12693');
  assert.equal(afiliadoDoLink('https://offers.cam4tracking.com/aff_c?aff_id=12a'), null);
  assert.equal(afiliadoDoLink('https://offers.cam4tracking.com/aff_c?offer_id=278'), null);
  assert.equal(afiliadoDoLink('lixo'), null);
});

test('CAM4: só miniaturas e links seguros do CAM4, link com a etiqueta vybelog', () => {
  const r = salasCam4([
    { nickname: 'Aninha699', gender: 'female', country: 'br', viewers: 80, thumb: 'https://snapshots.xcdnpro.com/thumbnails/Aninha699?s=abc+d/e=', link: 'https://offers.cam4tracking.com/aff_c?offer_id=278&aff_id=12693&url=https%3A%2F%2Fwww.cam4.com%2FAninha699' },
    { nickname: 'trans1', gender: 'shemale', country: 'co', viewers: 5, thumb: 'https://snapshots.xcdnpro.com/thumbnails/trans1', link: 'https://offers.cam4tracking.com/aff_c?aff_id=12693' },
    { nickname: 'mal', thumb: 'javascript:x', link: 'https://offers.cam4tracking.com/aff_c' },
    { nickname: 'fora', thumb: 'https://snapshots.xcdnpro.com/t/x', link: 'https://outro.com/x' }
  ]);
  assert.equal(r.length, 2);
  assert.equal(r[0].parceiro, 'cam4');
  assert.equal(r[0].usuario, 'Aninha699');
  assert.equal(r[0].genero, 'f');
  assert.equal(r[0].pais, 'BR');
  assert.equal(r[0].espectadores, 80);
  assert.equal(r[0].imagem, 'https://snapshots.xcdnpro.com/thumbnails/Aninha699?s=abc+d/e=');
  const link = new URL(r[0].link);
  assert.equal(link.searchParams.get('aff_sub'), 'vybelog');
  assert.equal(link.searchParams.get('url'), 'https://www.cam4.com/Aninha699');
  assert.equal(r[1].genero, 't');
  assert.deepEqual(salasCam4({ results: [] }), []);
});

test('CAM4: endereço da lista com filtros', () => {
  const u = new URL(enderecoCam4('12693', { genero: 'f', brasil: true, pagina: 1, porPagina: 24 }));
  assert.equal(u.origin + u.pathname, 'https://api.cam4pays.com/api/v1/cams/online.json');
  assert.equal(u.searchParams.get('aff_id'), '12693');
  assert.equal(u.searchParams.get('prog'), 'rs');
  assert.equal(u.searchParams.get('gender'), 'female');
  assert.equal(u.searchParams.get('country'), 'br');
  assert.equal(u.searchParams.get('limit'), '24');
  assert.equal(u.searchParams.get('page'), '2');
  const t = new URL(enderecoCam4('1', { genero: 't', brasil: false, pagina: 0, porPagina: 6 }));
  assert.equal(t.searchParams.get('gender'), 'shemale');
  assert.equal(t.searchParams.has('country'), false);
  assert.equal(new URL(enderecoCam4('1', { genero: null, brasil: false, pagina: 0, porPagina: 6 })).searchParams.has('gender'), false);
});

test('miniatura: Chaturbate ganha versão por minuto, CAM4 fica intacta (endereço assinado)', () => {
  const base = { usuario: 'a', nome: 'a', genero: 'f', espectadores: 0, pais: '', link: 'https://x' };
  assert.equal(imagemDaSala({ ...base, parceiro: 'chaturbate', imagem: 'https://thumb.live.mmcdn.com/ri/a.jpg' }, 7), 'https://thumb.live.mmcdn.com/ri/a.jpg?v=7');
  assert.equal(imagemDaSala({ ...base, parceiro: 'cam4', imagem: 'https://snapshots.xcdnpro.com/thumbnails/a?s=x' }, 7), 'https://snapshots.xcdnpro.com/thumbnails/a?s=x');
});

test('intercalar: alterna as duas listas', () => {
  assert.deepEqual(intercalar([1, 2, 3], ['a']), [1, 'a', 2, 3]);
  assert.deepEqual(intercalar([], ['a', 'b']), ['a', 'b']);
});

import { fontesDosParceiros } from './fontesAoVivo';

test('vitrines: só para parceiros com código de afiliado válido, na ordem da lista', () => {
  const f = fontesDosParceiros([
    { id: 'stripchat', nome: 'Stripchat', descricao: '', url: 'https://stripchat.com' },
    { id: 'chaturbate', nome: 'Chaturbate', descricao: '', url: 'https://chaturbate.com/in/?tour=LQps&campaign=sYKH3&track=default' },
    { id: 'cam4', nome: 'CAM4', descricao: '', url: 'https://offers.cam4tracking.com/aff_c?offer_id=278&aff_id=12693&aff_sub=vybelog' }
  ]);
  assert.deepEqual(f.map(x => x.parceiro), ['chaturbate', 'cam4']);
  const cam4 = new URL(f[1].endereco({ genero: 'f', regiao: true, pagina: 0, porPagina: 24 }));
  assert.equal(cam4.searchParams.get('aff_id'), '12693');
  assert.equal(cam4.searchParams.get('country'), 'br');
  assert.equal(new URL(f[0].endereco({ genero: null, regiao: true, pagina: 0, porPagina: 24 })).searchParams.get('region'), 'southamerica');
  assert.deepEqual(fontesDosParceiros([{ id: 'cam4', nome: 'CAM4', descricao: '', url: 'https://cam4.com' }]), []);
});

import { faixaAoVivoEm } from './aoVivo';

test('faixas ao vivo nas listas: depois do item `primeiro` e a cada `cada` itens', () => {
  const lugares = Array.from({ length: 30 }, (_, i) => faixaAoVivoEm(i, 5, 12)).map((f, i) => (f >= 0 ? `${i}:${f}` : '')).filter(Boolean);
  assert.deepEqual(lugares, ['5:0', '17:1', '29:2']);
  assert.equal(faixaAoVivoEm(2, 2, 10), 0);
  assert.equal(faixaAoVivoEm(12, 2, 10), 1);
  assert.equal(faixaAoVivoEm(1, 2, 10), -1);
});

import { trechoCircular } from './aoVivo';

test('trecho circular: pega n itens a partir de um ponto, voltando ao começo', () => {
  assert.deepEqual(trechoCircular([1, 2, 3, 4, 5], 3, 4), [4, 5, 1, 2]);
  assert.deepEqual(trechoCircular([1, 2], 7, 4), [2, 1]);
  assert.deepEqual(trechoCircular([], 0, 4), []);
});
