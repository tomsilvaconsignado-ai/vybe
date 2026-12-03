import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montarComReposts, chaveDoPost, podeRepostar } from './repost';
import type { Post } from '../types';

const base = (id: string, extra: Partial<Post> = {}): Post => ({
  id, userId: 'u-' + id, user: { id: 'u-' + id, username: 'user' + id, displayName: 'U' + id, avatarUrl: '', profileType: 'couple', isVerified: false, city: '' },
  content: 'texto ' + id, mediaUrls: [], tags: [], likesCount: 0, likedByCurrentUser: false, commentsCount: 0, savedByCurrentUser: false,
  comments: [], createdAt: 'há 1 h', createdAtIso: '2026-12-01T10:00:00Z', visibility: 'public', ...extra,
});
const mapear = (row: any) => base(row.id, { content: row.content, createdAtIso: row.created_at, createdAt: 'agora', userId: row.user_id, user: { ...base(row.id).user, id: row.user_id, username: row.user_id } });

test('repost vira a publicação original com quem repostou por cima', () => {
  const original = base('o1', { likesCount: 5 });
  const rows = [
    { id: 'r1', user_id: 'fa', content: 'olha isso', repost_of: 'o1', created_at: '2026-12-03T09:00:00Z' },
    { id: 'p2', user_id: 'x', content: 'normal', repost_of: null, created_at: '2026-12-03T08:00:00Z' },
  ];
  const lista = montarComReposts(rows, new Map([['o1', original]]), mapear);
  assert.equal(lista.length, 2);
  assert.equal(lista[0]!.id, 'o1');
  assert.equal(lista[0]!.likesCount, 5);
  assert.deepEqual({ id: lista[0]!.repost!.id, comment: lista[0]!.repost!.comment, by: lista[0]!.repost!.by.id }, { id: 'r1', comment: 'olha isso', by: 'fa' });
  // a ordem/paginação do feed segue a data do repost
  assert.equal(lista[0]!.createdAtIso, '2026-12-03T09:00:00Z');
  assert.equal(lista[1]!.id, 'p2');
  assert.equal(lista[1]!.repost, undefined);
});

test('repost de publicação que a pessoa não pode ver some do feed', () => {
  const rows = [{ id: 'r1', user_id: 'fa', content: '', repost_of: 'sumiu', created_at: '2026-12-03T09:00:00Z' }];
  assert.deepEqual(montarComReposts(rows, new Map(), mapear), []);
});

test('chave do feed separa o repost da original', () => {
  const o = base('o1');
  const r = { ...o, repost: { id: 'r1', comment: '', createdAt: '', by: o.user } };
  assert.equal(chaveDoPost(o), 'o1');
  assert.equal(chaveDoPost(r), 'r:r1');
});

test('quem pode repostar e levar ao story', () => {
  const pub = base('o1');
  assert.deepEqual(podeRepostar(pub, 'outra'), { perfil: true, story: true });
  assert.deepEqual(podeRepostar(pub, pub.userId), { perfil: false, story: true });
  assert.deepEqual(podeRepostar(base('c', { visibility: 'connections_only' }), 'outra'), { perfil: false, story: false });
  assert.deepEqual(podeRepostar(base('c', { communityId: 'com' }), 'outra'), { perfil: false, story: false });
  assert.deepEqual(podeRepostar(base('c', { allowReposts: false }), 'outra'), { perfil: false, story: false });
  // o dono ainda pode pôr no story a própria publicação com repost desligado para os outros
  assert.deepEqual(podeRepostar(base('c', { allowReposts: false }), 'u-c'), { perfil: false, story: true });
});
