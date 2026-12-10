import { supabase, uploadPublicMedia } from './supabase';
import { avatarOrDefault } from './profiles';
import { formatRelativeTime } from './social';
import { Story, StoryGroup, StorySticker } from '../types';
import { avisarAcaoMissao } from './missoes';
import { uploadPosterFor } from './videoPoster';

export async function fetchStoryGroups(me: string): Promise<StoryGroup[]> {
  const { data, error } = await supabase
    .from('stories')
    .select('id, user_id, media_url, media_type, caption, audience, created_at, expires_at, post_id, author:profiles!stories_user_id_fkey(username, display_name, avatar_url), story_views(viewer_id), '
      + 'post:posts!stories_post_id_fkey(id, content, media_urls, media_type, author:profiles!posts_user_id_fkey(username, avatar_url, display_name)), '
      + 'story_tags(user_id, profile:profiles!story_tags_user_id_fkey(username)), story_reactions(user_id, emoji), sticker, story_respostas(user_id, opcao, texto)')
    .gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: true });

  if (error) {
    console.error('[Vybelog] Falha ao carregar stories:', error.message);
    return [];
  }

  const groups = new Map<string, StoryGroup>();
  for (const row of data as any[]) {
    const story: Story = {
      id: row.id,
      userId: row.user_id,
      mediaUrl: row.media_url,
      mediaType: row.media_type,
      caption: row.caption ?? undefined,
      audience: row.audience,
      createdAt: formatRelativeTime(row.created_at),
      expiresAt: row.expires_at,
      // O RLS devolve ao autor todas as visualizações e aos demais só a própria
      viewedByMe: row.user_id === me || (row.story_views ?? []).some((v: any) => v.viewer_id === me),
      // publicação levada ao story: null quando quem vê não alcança a publicação (bloqueio, ficou só conexões...)
      sharedPost: row.post_id ? (row.post ? {
        id: row.post.id,
        username: row.post.author?.username ?? '',
        avatarUrl: avatarOrDefault(row.post.author?.avatar_url, row.post.author?.display_name ?? 'U'),
        content: row.post.content ?? '',
        mediaUrl: row.post.media_urls?.[0] ?? '',
        mediaType: row.post.media_type === 'video' ? 'video' : 'image'
      } : null) : undefined,
      tags: (row.story_tags ?? []).map((t: any) => ({ userId: t.user_id, username: t.profile?.username ?? '' })).filter((t: any) => t.username),
      myReaction: (row.story_reactions ?? []).find((r: any) => r.user_id === me)?.emoji,
      sticker: row.sticker ?? undefined,
      myAnswer: (() => {
        const r = (row.story_respostas ?? []).find((x: any) => x.user_id === me);
        return r ? { opcao: r.opcao ?? undefined, texto: r.texto ?? undefined } : undefined;
      })()
    };
    const group: StoryGroup = groups.get(row.user_id) ?? {
      userId: row.user_id,
      username: row.author?.username ?? '',
      displayName: row.author?.display_name ?? '',
      avatarUrl: avatarOrDefault(row.author?.avatar_url, row.author?.display_name ?? 'U'),
      stories: [],
      hasUnseen: false
    };
    group.stories.push(story);
    group.hasUnseen = group.hasUnseen || !story.viewedByMe;
    groups.set(row.user_id, group);
  }

  // O próprio usuário primeiro; depois quem tem story não visto
  return [...groups.values()].sort((a, b) =>
    (a.userId === me ? -1 : b.userId === me ? 1 : 0) || Number(b.hasUnseen) - Number(a.hasUnseen)
  );
}

export async function publishStory(me: string, file: File, caption: string, audience: 'all' | 'connections', sticker?: StorySticker) {
  const extension = file.name.split('.').pop()?.toLowerCase() || 'jpg';
  const path = `${me}/stories/${crypto.randomUUID()}.${extension}`;
  const { publicUrl, error: uploadError } = await uploadPublicMedia(file, path);
  if (uploadError || !publicUrl) return uploadError?.message ?? 'Falha no envio da mídia.';
  if (file.type.startsWith('video/')) await uploadPosterFor(file, path);
  const { error } = await supabase.from('stories').insert({
    user_id: me,
    media_url: publicUrl,
    media_type: file.type.startsWith('video/') ? 'video' : 'image',
    caption: caption.trim() || null,
    audience,
    sticker: sticker ?? null
  });
  if (error?.message.includes('row-level security')) return 'Sua conta está com publicações restritas.';
  if (!error) avisarAcaoMissao();
  return error?.message ?? null;
}

export async function markStoryViewed(me: string, storyId: string) {
  // upsert ignora visualizações repetidas
  await supabase.from('story_views').upsert({ story_id: storyId, viewer_id: me }, { onConflict: 'story_id,viewer_id', ignoreDuplicates: true });
}

export async function fetchStoryViewers(storyId: string) {
  const { data } = await supabase
    .from('story_views')
    .select('viewed_at, viewer:profiles!story_views_viewer_id_fkey(id, username, display_name, avatar_url)')
    .eq('story_id', storyId)
    .order('viewed_at', { ascending: false });
  return ((data ?? []) as any[]).map(v => ({
    id: v.viewer?.id as string,
    displayName: v.viewer?.display_name as string,
    username: v.viewer?.username as string,
    avatarUrl: avatarOrDefault(v.viewer?.avatar_url, v.viewer?.display_name ?? 'U'),
    viewedAt: formatRelativeTime(v.viewed_at)
  }));
}

export async function deleteStory(storyId: string) {
  const { error } = await supabase.from('stories').delete().eq('id', storyId);
  return error?.message ?? null;
}

// ----------------- REAÇÕES, COMENTÁRIOS E MARCAÇÕES ----------------- //

export const REACOES_STORY = ['❤️', '🔥', '😍', '😂', '😮', '👏'] as const;

/** Reage ao story (trocar = outro emoji; o mesmo emoji de novo tira a reação) */
export async function reagirAoStory(me: string, storyId: string, emoji: string | null) {
  const { error } = emoji
    ? await supabase.from('story_reactions').upsert({ story_id: storyId, user_id: me, emoji }, { onConflict: 'story_id,user_id' })
    : await supabase.from('story_reactions').delete().eq('story_id', storyId).eq('user_id', me);
  return error?.message ?? null;
}

export interface StoryComment { id: string; userId: string; username: string; avatarUrl: string; content: string; createdAt: string }

export async function fetchStoryComments(storyId: string): Promise<StoryComment[]> {
  const { data } = await supabase
    .from('story_comments')
    .select('id, user_id, content, created_at, author:profiles!story_comments_user_id_fkey(username, display_name, avatar_url)')
    .eq('story_id', storyId)
    .order('created_at', { ascending: true })
    .limit(200);
  return ((data ?? []) as any[]).map(c => ({
    id: c.id,
    userId: c.user_id,
    username: c.author?.username ?? '',
    avatarUrl: avatarOrDefault(c.author?.avatar_url, c.author?.display_name ?? 'U'),
    content: c.content,
    createdAt: formatRelativeTime(c.created_at)
  }));
}

export async function comentarNoStory(me: string, storyId: string, texto: string) {
  const { error } = await supabase.from('story_comments').insert({ story_id: storyId, user_id: me, content: texto.trim() });
  if (!error) avisarAcaoMissao();
  return error ? (error.message.includes('row-level security') ? 'Não é possível comentar neste story.' : error.message) : null;
}

export async function apagarComentarioDoStory(commentId: string) {
  const { error } = await supabase.from('story_comments').delete().eq('id', commentId);
  return error?.message ?? null;
}

/** Quem reagiu (só o dono do story enxerga) */
export async function fetchStoryReactions(storyId: string) {
  const { data } = await supabase
    .from('story_reactions')
    .select('emoji, user:profiles!story_reactions_user_id_fkey(id, username, display_name, avatar_url)')
    .eq('story_id', storyId);
  return new Map(((data ?? []) as any[]).map(r => [r.user?.id as string, r.emoji as string]));
}

/** Tira a minha marcação de um story */
export async function removerMarcacao(me: string, storyId: string) {
  const { error } = await supabase.from('story_tags').delete().eq('story_id', storyId).eq('user_id', me);
  return error?.message ?? null;
}

// ----------------- ENQUETE E PERGUNTA ----------------- //

/** Vota na enquete (opcao 0/1) ou responde a pergunta (texto); responder de novo troca a resposta */
export async function responderStory(me: string, storyId: string, resposta: { opcao: number } | { texto: string }) {
  const linha = 'opcao' in resposta ? { opcao: resposta.opcao, texto: null } : { opcao: null, texto: resposta.texto.trim() };
  const { error } = await supabase.from('story_respostas').upsert({ story_id: storyId, user_id: me, ...linha }, { onConflict: 'story_id,user_id' });
  if (!error) avisarAcaoMissao();
  return error ? (error.message.includes('row-level security') ? 'Não é possível responder a este story.' : error.message) : null;
}

/** Votos de cada opção (só para o dono e para quem já votou) */
export async function placarEnquete(storyId: string): Promise<[number, number] | null> {
  const { data } = await supabase.rpc('story_enquete_placar', { p_story: storyId });
  const linhas = (data ?? []) as { opcao: number; total: number }[];
  if (!linhas.length) return null;
  return [linhas.find(l => l.opcao === 0)?.total ?? 0, linhas.find(l => l.opcao === 1)?.total ?? 0];
}

export interface RespostaStory { userId: string; username: string; avatarUrl: string; opcao?: number; texto?: string }

/** Quem respondeu (só o dono do story enxerga) */
export async function fetchRespostasStory(storyId: string): Promise<RespostaStory[]> {
  const { data } = await supabase
    .from('story_respostas')
    .select('user_id, opcao, texto, created_at, user:profiles!story_respostas_user_id_fkey(username, display_name, avatar_url)')
    .eq('story_id', storyId)
    .order('created_at', { ascending: false });
  return ((data ?? []) as any[]).map(r => ({
    userId: r.user_id,
    username: r.user?.username ?? '',
    avatarUrl: avatarOrDefault(r.user?.avatar_url, r.user?.display_name ?? 'U'),
    opcao: r.opcao ?? undefined,
    texto: r.texto ?? undefined
  }));
}
