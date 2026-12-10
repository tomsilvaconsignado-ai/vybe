import { supabase } from './supabase';
import { mapProfileRow, avatarOrDefault } from './profiles';
import { Post, PostComment, UserProfile } from '../types';
import { montarComReposts } from './repost';

// ----------------- FORMATAÇÃO ----------------- //

export function formatRelativeTime(iso: string): string {
  const seconds = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (seconds < 60) return 'Agora mesmo';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `há ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `há ${hours} h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `há ${days} d`;
  return new Date(iso).toLocaleDateString('pt-BR');
}

// Respeita a escolha de privacidade de localização do autor
export function formatLocation(city: string, state: string, privacy: UserProfile['locationPrivacy']): string {
  if (privacy === 'hidden') return 'Localização oculta';
  if (privacy === 'approximate_region') return state ? `Região de ${state}` : 'Região aproximada';
  return [city, state].filter(Boolean).join(', ');
}

// ----------------- PERFIS ----------------- //

const PROFILE_SELECT = '*, joint_partners(*), compatibility_preferences(*), albums!albums_user_id_fkey(id, visibility), profile_growth(founder_number, ambassador, vip_until, featured_until, badges)';

export async function fetchProfiles(excludeUserId: string): Promise<UserProfile[]> {
  const { data, error } = await supabase
    .from('profiles')
    .select(PROFILE_SELECT)
    .neq('id', excludeUserId)
    .neq('status', 'blocked')
    .order('last_active_at', { ascending: false })
    .limit(200);

  if (error) {
    console.error('[Vybelog] Falha ao carregar perfis:', error.message);
    return [];
  }
  return data.map(mapOtherProfile);
}

// Perfil avulso (ex.: aberto pela lista de seguidores e fora dos 200 carregados na descoberta)
export async function fetchProfileById(id: string): Promise<UserProfile | null> {
  const { data, error } = await supabase.from('profiles').select(PROFILE_SELECT).eq('id', id).maybeSingle();
  if (error || !data) return null;
  return mapOtherProfile(data);
}

// Vários perfis de uma vez (ex.: pessoas próximas que não estavam entre os carregados)
export async function fetchProfilesByIds(ids: string[]): Promise<UserProfile[]> {
  if (ids.length === 0) return [];
  const { data, error } = await supabase.from('profiles').select(PROFILE_SELECT).in('id', ids.slice(0, 300)).neq('status', 'blocked');
  if (error || !data) return [];
  return data.map(mapOtherProfile);
}

function mapOtherProfile(row: any): UserProfile {
  const profile = mapProfileRow(row);
  // Perfis de terceiros exibem a localização conforme a privacidade escolhida
  if (row.location_privacy !== 'city') {
    profile.city = formatLocation(row.city, row.state, row.location_privacy);
    profile.state = '';
  }
  // No modo discreto o banco só guarda o dia da atividade; não exibe "há X h"
  profile.lastActive = row.discreet_mode_enabled ? 'Modo discreto' : row.show_online_status === false ? '' : formatRelativeTime(row.last_active_at);
  // Só o tipo de cada álbum (para o selo de cofre); o conteúdo é carregado no perfil
  profile.albums = (row.albums ?? []).map((a: { id: string; visibility: UserProfile['albums'][number]['visibility'] }) => ({
    id: a.id, userId: row.id, title: '', description: '', coverUrl: '', visibility: a.visibility,
    mediaCount: 0, allowedUserIds: [], pendingRequestUserIds: [], items: [], createdAt: ''
  }));
  return profile;
}

// ----------------- SEGUIR E CONEXÕES ----------------- //

export interface SocialGraph {
  following: string[];
  connections: string[];
  incomingRequests: string[];
  outgoingRequests: string[];
}

export async function fetchSocialGraph(me: string): Promise<SocialGraph> {
  const [followsRes, connectionsRes] = await Promise.all([
    supabase.from('follows').select('following_id').eq('follower_id', me),
    supabase.from('connections').select('requester_id, addressee_id, status').or(`requester_id.eq.${me},addressee_id.eq.${me}`)
  ]);

  const graph: SocialGraph = { following: [], connections: [], incomingRequests: [], outgoingRequests: [] };
  graph.following = (followsRes.data ?? []).map(f => f.following_id);

  for (const c of connectionsRes.data ?? []) {
    const other = c.requester_id === me ? c.addressee_id : c.requester_id;
    if (c.status === 'accepted') graph.connections.push(other);
    else if (c.addressee_id === me) graph.incomingRequests.push(other);
    else graph.outgoingRequests.push(other);
  }
  return graph;
}

export async function setFollow(me: string, target: string, follow: boolean) {
  const { error } = follow
    ? await supabase.from('follows').insert({ follower_id: me, following_id: target })
    : await supabase.from('follows').delete().eq('follower_id', me).eq('following_id', target);
  return error?.message ?? null;
}

// ----------------- LISTAS DE SEGUIDORES / SEGUINDO ----------------- //

export type FollowListKind = 'followers' | 'following';

export interface FollowListEntry {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  profileType: UserProfile['profileType'];
  isVerified: boolean;
}

const toFollowEntry = (row: any): FollowListEntry => ({
  id: row.id,
  username: row.username,
  displayName: row.display_name,
  avatarUrl: avatarOrDefault(row.avatar_url, row.display_name),
  profileType: row.profile_type,
  isVerified: row.is_verified
});

// As próprias listas vêm direto da tabela; as de outros perfis, pela RPC follow_list
// (que esconde bloqueados e quem está no modo discreto). Sem a RPC no banco, só as próprias funcionam.
export async function fetchFollowList(me: string, target: string, kind: FollowListKind): Promise<{ entries: FollowListEntry[]; unavailable: boolean }> {
  const { data, error } = await supabase.rpc('follow_list', { target, list_kind: kind });
  if (!error) return { entries: (data ?? []).map(toFollowEntry), unavailable: false };
  if (error.code !== 'PGRST202' || target !== me) {
    if (error.code !== 'PGRST202') console.error('[Vybelog] Falha ao carregar lista:', error.message);
    return { entries: [], unavailable: error.code === 'PGRST202' };
  }

  const [mine, other] = kind === 'followers' ? ['following_id', 'follower_id'] : ['follower_id', 'following_id'];
  const { data: rows } = await supabase.from('follows').select(other).eq(mine, me).order('created_at', { ascending: false });
  const ids = (rows ?? []).map((r: any) => r[other] as string);
  if (ids.length === 0) return { entries: [], unavailable: false };
  const { data: people } = await supabase
    .from('profiles')
    .select('id, username, display_name, avatar_url, profile_type, is_verified')
    .in('id', ids);
  const byId = new Map((people ?? []).map(p => [p.id, toFollowEntry(p)]));
  return { entries: ids.map(id => byId.get(id)).filter((e): e is FollowListEntry => Boolean(e)), unavailable: false };
}

// Remover alguém dos meus seguidores (sem bloquear). Retorna 'unavailable' se o banco ainda não permite.
export async function removeFollower(me: string, follower: string): Promise<string | null> {
  const { data, error } = await supabase.from('follows').delete().eq('follower_id', follower).eq('following_id', me).select('follower_id');
  if (error) return error.message;
  return data && data.length > 0 ? null : 'unavailable';
}

export async function sendConnectionRequest(me: string, target: string) {
  const { error } = await supabase.from('connections').insert({ requester_id: me, addressee_id: target });
  if (error?.code === '23505') return 'Já existe uma solicitação de conexão entre vocês.';
  if (error?.message.includes('row-level security')) return 'Não é possível pedir conexão com este perfil.';
  return error?.message ?? null;
}

// ----------------- BLOQUEIO ----------------- //

export interface BlockedUser {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string;
}

export async function fetchBlockedUsers(me: string): Promise<BlockedUser[]> {
  const { data, error } = await supabase
    .from('user_blocks')
    .select('blocked_id, created_at, profile:profiles!user_blocks_blocked_id_fkey(username, display_name, avatar_url)')
    .eq('blocker_id', me)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('[Vybelog] Falha ao carregar bloqueios:', error.message);
    return [];
  }
  return (data as any[]).map(row => ({
    id: row.blocked_id,
    username: row.profile?.username ?? '',
    displayName: row.profile?.display_name ?? 'Perfil indisponível',
    avatarUrl: avatarOrDefault(row.profile?.avatar_url, row.profile?.display_name ?? 'U')
  }));
}

// O banco desfaz seguir, conexão e acessos a cofre entre os dois e arquiva as conversas
export async function blockUser(target: string) {
  const { error } = await supabase.rpc('block_user', { target });
  return error?.message ?? null;
}

export async function unblockUser(me: string, target: string) {
  const { error } = await supabase.from('user_blocks').delete().eq('blocker_id', me).eq('blocked_id', target);
  return error?.message ?? null;
}

export async function acceptConnectionRequest(me: string, requester: string) {
  const { error } = await supabase
    .from('connections')
    .update({ status: 'accepted', responded_at: new Date().toISOString() })
    .eq('requester_id', requester)
    .eq('addressee_id', me);
  return error?.message ?? null;
}

// ----------------- FEED ----------------- //

const AUTHOR_COLUMNS = 'id, username, display_name, avatar_url, profile_type, is_verified, city, state, location_privacy';

export const POST_SELECT = `
  *,
  author:profiles!posts_user_id_fkey(${AUTHOR_COLUMNS}),
  post_polls(id, question, options, post_poll_votes(user_id, option_id)),
  post_comments(id, user_id, content, likes_count, created_at, parent_id, author:profiles!post_comments_user_id_fkey(id, username, display_name, avatar_url, is_verified)),
  my_like:post_likes(user_id),
  my_save:post_saves(user_id)
`;

export function mapPostRow(row: any, me: string): Post {
  const author = row.author;
  const poll = Array.isArray(row.post_polls) ? row.post_polls[0] : row.post_polls;
  const votes: { user_id: string; option_id: string }[] = poll?.post_poll_votes ?? [];

  const comments: PostComment[] = (row.post_comments ?? [])
    .sort((a: any, b: any) => a.created_at.localeCompare(b.created_at))
    .map((c: any) => ({
      id: c.id,
      postId: row.id,
      userId: c.user_id,
      username: c.author?.username ?? '',
      userDisplayName: c.author?.display_name ?? 'Usuário',
      userAvatar: avatarOrDefault(c.author?.avatar_url, c.author?.display_name ?? 'U'),
      isVerified: c.author?.is_verified ?? false,
      content: c.content,
      createdAt: formatRelativeTime(c.created_at),
      likesCount: c.likes_count,
      parentId: c.parent_id ?? undefined
    }));

  return {
    id: row.id,
    userId: row.user_id,
    user: {
      id: author?.id ?? row.user_id,
      username: author?.username ?? '',
      displayName: author?.display_name ?? 'Usuário',
      avatarUrl: avatarOrDefault(author?.avatar_url, author?.display_name ?? 'U'),
      profileType: author?.profile_type ?? 'couple',
      isVerified: author?.is_verified ?? false,
      city: author ? formatLocation(author.city, author.state, author.location_privacy) : ''
    },
    content: row.content,
    mediaUrls: row.media_urls ?? [],
    mediaType: row.media_type,
    tags: row.tags ?? [],
    location: row.location ?? undefined,
    poll: poll ? {
      question: poll.question,
      options: (poll.options ?? []).map((o: { id: string; text: string }) => ({
        id: o.id,
        text: o.text,
        votes: votes.filter(v => v.option_id === o.id).length
      })),
      voterIds: Object.fromEntries(votes.map(v => [v.user_id, v.option_id]))
    } : undefined,
    likesCount: row.likes_count,
    likedByCurrentUser: (row.my_like ?? []).some((l: any) => l.user_id === me),
    commentsCount: row.comments_count,
    savedByCurrentUser: (row.my_save ?? []).length > 0,
    comments,
    createdAt: formatRelativeTime(row.created_at),
    createdAtIso: row.created_at,
    visibility: row.visibility,
    communityId: row.community_id ?? undefined,
    allowReposts: row.allow_reposts ?? true,
    pinnedCommentId: row.pinned_comment_id ?? undefined
  };
}

// Reposts: busca as originais de uma vez e troca cada repost pela original (lib/repost.ts)
async function comReposts(rows: any[], me: string): Promise<Post[]> {
  const ids = [...new Set(rows.filter(r => r.repost_of).map(r => r.repost_of as string))];
  let originais = new Map<string, Post>();
  if (ids.length) {
    const { data } = await supabase.from('posts').select(POST_SELECT).in('id', ids);
    originais = new Map((data ?? []).map((row: any) => [row.id as string, mapPostRow(row, me)]));
  }
  return montarComReposts(rows, originais, row => mapPostRow(row, me));
}

export const FEED_PAGE_SIZE = 20;

/** Filtros do feed aplicados no servidor (cada página já vem filtrada) */
export type FeedFilter = { autores?: string[]; verificados?: boolean };

// Feed em páginas: a primeira abre rápido; as seguintes chegam ao rolar (antes = data da última publicação carregada)
export async function fetchFeed(me: string, before?: string, filtro: FeedFilter = {}): Promise<Post[]> {
  // "Verificados": o autor precisa ser verificado (junção obrigatória com o perfil)
  const select = filtro.verificados ? POST_SELECT.replace('author:profiles!posts_user_id_fkey(', 'author:profiles!posts_user_id_fkey!inner(') : POST_SELECT;
  let query = supabase
    .from('posts')
    .select(select)
    .is('community_id', null)
    .order('created_at', { ascending: false })
    .limit(FEED_PAGE_SIZE);
  if (before) query = query.lt('created_at', before);
  if (filtro.autores) query = query.in('user_id', filtro.autores.length ? filtro.autores : [me]);
  if (filtro.verificados) query = query.eq('author.is_verified', true);
  const { data, error } = await query;

  if (error) {
    console.error('[Vybelog] Falha ao carregar feed:', error.message);
    return [];
  }
  return comReposts(data, me);
}

// Quantas publicações chegaram depois da mais recente do feed (consulta leve: só a contagem)
export async function countNewPosts(me: string, since: string, filtro: FeedFilter = {}): Promise<number> {
  let query = supabase
    .from('posts')
    .select(filtro.verificados ? 'id, author:profiles!posts_user_id_fkey!inner(is_verified)' : 'id', { count: 'exact', head: true })
    .is('community_id', null)
    .gt('created_at', since)
    .neq('user_id', me);
  if (filtro.autores) query = query.in('user_id', filtro.autores.length ? filtro.autores : [me]);
  if (filtro.verificados) query = query.eq('author.is_verified', true);
  const { count, error } = await query;
  return error ? 0 : count ?? 0;
}

// "Para você": ordem calculada no banco (interações, quem você segue, novidade), respeitando as regras de acesso
export async function fetchForYou(me: string, offset = 0): Promise<Post[]> {
  const { data: ordem, error } = await supabase.rpc('feed_for_you', { p_limit: FEED_PAGE_SIZE, p_offset: offset });
  if (error) {
    console.error('[Vybelog] Falha ao carregar "Para você":', error.message);
    return fetchFeed(me);
  }
  const ids = (ordem as { post_id: string }[]).map(o => o.post_id);
  if (!ids.length) return [];
  const { data } = await supabase.from('posts').select(POST_SELECT).in('id', ids);
  const porId = new Map((data ?? []).map((row: any) => [row.id as string, row]));
  return comReposts(ids.map(id => porId.get(id)).filter(Boolean), me);
}

/** @usuario → id do perfil (links das menções) */
export async function profileIdByUsername(username: string): Promise<string | null> {
  const { data } = await supabase.rpc('profile_id_by_username', { p_username: username });
  return (data as string | null) ?? null;
}

export async function fetchPost(postId: string, me: string): Promise<Post | null> {
  const { data, error } = await supabase
    .from('posts')
    .select(POST_SELECT)
    .eq('id', postId)
    .maybeSingle();
  if (error || !data) return null;
  // link de um repost abre a publicação original
  if ((data as any).repost_of) return fetchPost((data as any).repost_of, me);
  return mapPostRow(data, me);
}

export async function insertPost(
  me: string,
  content: string,
  mediaUrls: string[],
  tags: string[],
  poll?: { question: string; options: string[] },
  mediaType: 'image' | 'video' = 'image'
): Promise<{ postId: string | null; error: string | null }> {
  const { data, error } = await supabase
    .from('posts')
    .insert({ user_id: me, content, media_urls: mediaUrls, tags, media_type: mediaType })
    .select('id')
    .single();
  if (error) return { postId: null, error: error.message };

  if (poll && poll.question && poll.options.length >= 2) {
    const { error: pollError } = await supabase.from('post_polls').insert({
      post_id: data.id,
      question: poll.question,
      options: poll.options.map((text, i) => ({ id: `opt_${i}`, text }))
    });
    if (pollError) return { postId: data.id, error: pollError.message };
  }
  return { postId: data.id, error: null };
}

export async function removePost(postId: string) {
  const { error } = await supabase.from('posts').delete().eq('id', postId);
  return error?.message ?? null;
}

export async function setLike(me: string, postId: string, like: boolean) {
  const { error } = like
    ? await supabase.from('post_likes').insert({ post_id: postId, user_id: me })
    : await supabase.from('post_likes').delete().eq('post_id', postId).eq('user_id', me);
  return error?.message ?? null;
}

export async function setSave(me: string, postId: string, save: boolean) {
  const { error } = save
    ? await supabase.from('post_saves').insert({ post_id: postId, user_id: me })
    : await supabase.from('post_saves').delete().eq('post_id', postId).eq('user_id', me);
  return error?.message ?? null;
}

/** Fixa (ou solta, com null) um comentário na minha publicação */
export async function fixarComentario(postId: string, commentId: string | null) {
  const { error } = await supabase.from('posts').update({ pinned_comment_id: commentId }).eq('id', postId);
  return error?.message ?? null;
}

/** Publicações que salvei, da mais recente para a mais antiga (as que deixei de poder ver ficam de fora) */
export async function fetchSavedPosts(me: string): Promise<Post[]> {
  const { data: salvos, error } = await supabase
    .from('post_saves')
    .select('post_id')
    .eq('user_id', me)
    .order('created_at', { ascending: false })
    .limit(60);
  if (error || !salvos?.length) return [];
  const ids = salvos.map(s => s.post_id as string);
  const { data } = await supabase.from('posts').select(POST_SELECT).in('id', ids);
  const porId = new Map((data ?? []).map((row: any) => [row.id as string, mapPostRow(row, me)]));
  return ids.map(id => porId.get(id)).filter((p): p is Post => Boolean(p));
}

export async function insertComment(me: string, postId: string, content: string, parentId?: string) {
  const { error } = await supabase.from('post_comments').insert({ post_id: postId, user_id: me, content, parent_id: parentId ?? null });
  return error?.message ?? null;
}

export async function insertPollVote(me: string, postId: string, optionId: string) {
  const { data: poll } = await supabase.from('post_polls').select('id').eq('post_id', postId).maybeSingle();
  if (!poll) return 'Enquete não encontrada.';
  const { error } = await supabase.from('post_poll_votes').insert({ poll_id: poll.id, user_id: me, option_id: optionId });
  return error?.message ?? null;
}

// ----------------- COMUNIDADES ----------------- //

// fetchCommunities e a entrada/saída de comunidades ficam em lib/comunidades.ts

// Publicações de um perfil (independe do feed, que traz só as mais recentes de todos)
export async function fetchUserPosts(userId: string, me: string): Promise<Post[]> {
  const { data, error } = await supabase
    .from('posts')
    .select(POST_SELECT)
    .eq('user_id', userId)
    .is('community_id', null)
    .order('created_at', { ascending: false })
    .limit(60);
  if (error) {
    console.error('[Vybelog] Falha ao carregar publicações do perfil:', error.message);
    return [];
  }
  return comReposts(data, me);
}

// ----------------- REPOST E STORY COM PUBLICAÇÃO ----------------- //

const erroDeCompartilhar = (msg: string) =>
  msg.includes('uq_posts_repost') || msg.includes('duplicate') ? 'Você já repostou esta publicação.'
    : msg.includes('row-level security') ? 'Esta publicação não pode ser compartilhada.'
    : msg;

/** Reposta no próprio perfil (comentário opcional). Devolve o id do repost. */
export async function repostar(me: string, postId: string, comentario: string): Promise<{ id: string | null; error: string | null }> {
  const { data, error } = await supabase
    .from('posts')
    .insert({ user_id: me, content: comentario.trim(), media_urls: [], repost_of: postId })
    .select('id')
    .single();
  return error ? { id: null, error: erroDeCompartilhar(error.message) } : { id: data.id as string, error: null };
}

/** Coloca a publicação no story (a mídia vem da própria publicação, no banco) */
export async function publicacaoNoStory(me: string, postId: string, legenda: string, audience: 'all' | 'connections') {
  const { error } = await supabase.from('stories').insert({ user_id: me, media_url: '', post_id: postId, caption: legenda.trim() || null, audience });
  return error ? erroDeCompartilhar(error.message) : null;
}

/** Liga/desliga o repost de uma publicação minha (desligar desfaz os reposts dela) */
export async function definirRepostDaPublicacao(postId: string, permitir: boolean) {
  const { error } = await supabase.from('posts').update({ allow_reposts: permitir }).eq('id', postId);
  return error?.message ?? null;
}
