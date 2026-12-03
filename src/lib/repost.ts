// Repost: no banco é uma publicação que aponta para a original (repost_of). No feed, aparece a original
// (curtidas e comentários dela) com "fulano repostou" por cima. Funções puras, testadas em repost.test.ts.
import type { Post } from '../types';

/** Chave única no feed: o repost e a original podem aparecer juntos */
export const chaveDoPost = (p: Post) => (p.repost ? `r:${p.repost.id}` : p.id);

/**
 * Troca cada linha de repost pela publicação original (já carregada em `originais`).
 * Original fora do alcance de quem vê (bloqueio, só conexões, apagada): o repost não aparece.
 */
export function montarComReposts(rows: any[], originais: Map<string, Post>, mapear: (row: any) => Post): Post[] {
  const lista: Post[] = [];
  for (const row of rows) {
    if (!row.repost_of) { lista.push(mapear(row)); continue; }
    const original = originais.get(row.repost_of);
    if (!original) continue;
    const proprio = mapear(row);
    lista.push({
      ...original,
      createdAtIso: row.created_at,
      repost: { id: row.id, comment: proprio.content ?? '', createdAt: proprio.createdAt, by: proprio.user },
    });
  }
  return lista;
}

/** O que a pessoa pode fazer com a publicação: repostar no perfil e/ou colocar no story */
export function podeRepostar(post: Post, eu: string): { perfil: boolean; story: boolean } {
  const aberta = post.visibility === 'public' && !post.communityId;
  if (!aberta) return { perfil: false, story: false };
  if (post.userId === eu) return { perfil: false, story: true };
  const liberada = post.allowReposts !== false;
  return { perfil: liberada, story: liberada };
}
