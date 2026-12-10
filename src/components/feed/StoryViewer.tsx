import React, { useEffect, useRef, useState } from 'react';
import { X, Eye, Trash2, Users, MessageCircle, Send, Repeat2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { StoryGroup } from '../../types';
import {
  deleteStory, fetchStoryViewers, markStoryViewed, REACOES_STORY, reagirAoStory, fetchStoryComments,
  comentarNoStory, apagarComentarioDoStory, fetchStoryReactions, removerMarcacao, type StoryComment,
  responderStory, placarEnquete, fetchRespostasStory, type RespostaStory
} from '../../lib/stories';
import { AdesivoStory } from './AdesivoStory';
import { notify, askConfirm } from '../common/Feedback';
import { posterOf } from '../../lib/videoPoster';

interface StoryViewerProps {
  groups: StoryGroup[];
  startGroupIndex: number;
  /** abrir direto neste story (link de notificação) */
  startStoryId?: string | null;
  onClose: () => void;
}

const IMAGE_DURATION_MS = 5000;

type Viewer = Awaited<ReturnType<typeof fetchStoryViewers>>[number];

export const StoryViewer: React.FC<StoryViewerProps> = ({ groups, startGroupIndex, startStoryId = null, onClose }) => {
  const { currentUser, refreshStories, setSelectedProfileId, startOrOpenConversation, setOpenPostId } = useApp();
  const [groupIndex, setGroupIndex] = useState(startGroupIndex);
  const [storyIndex, setStoryIndex] = useState(() => {
    const stories = groups[startGroupIndex]?.stories ?? [];
    const pedido = startStoryId ? stories.findIndex(s => s.id === startStoryId) : -1;
    if (pedido >= 0) return pedido;
    // Começa no primeiro story ainda não visto, como no Instagram
    const firstUnseen = stories.findIndex(s => !s.viewedByMe);
    return firstUnseen > 0 ? firstUnseen : 0;
  });
  const [progress, setProgress] = useState(0);
  const [paused, setPaused] = useState(false);
  const [viewers, setViewers] = useState<Viewer[] | null>(null);
  const [reacoesDosViewers, setReacoesDosViewers] = useState<Map<string, string>>(new Map());
  const [comments, setComments] = useState<StoryComment[] | null>(null);
  const [texto, setTexto] = useState('');
  const [digitando, setDigitando] = useState(false);
  const [minhaReacao, setMinhaReacao] = useState<Record<string, string | undefined>>({});
  const [semMarcacao, setSemMarcacao] = useState<Set<string>>(new Set());
  // enquete/pergunta: placar, minha resposta (enquanto a lista não recarrega) e respostas (dono)
  const [placar, setPlacar] = useState<[number, number] | null>(null);
  const [minhaResposta, setMinhaResposta] = useState<Record<string, { opcao?: number; texto?: string }>>({});
  const [respostas, setRespostas] = useState<RespostaStory[] | null>(null);
  const [painelRespostas, setPainelRespostas] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  // Toque curto navega; segurar só pausa (como no Instagram)
  const pressStartedAt = useRef(0);

  const group = groups[groupIndex];
  const story = group?.stories[storyIndex];
  const isMine = group?.userId === currentUser.id;
  // painel aberto ou digitando: o story para de andar
  const parado = paused || !!viewers || !!comments || digitando || painelRespostas;

  const next = () => {
    if (!group) return;
    if (storyIndex < group.stories.length - 1) setStoryIndex(storyIndex + 1);
    else if (groupIndex < groups.length - 1) { setGroupIndex(groupIndex + 1); setStoryIndex(0); }
    else onClose();
  };
  const prev = () => {
    if (storyIndex > 0) setStoryIndex(storyIndex - 1);
    else if (groupIndex > 0) { setGroupIndex(groupIndex - 1); setStoryIndex(0); }
  };

  // Registra visualização e reinicia o progresso a cada story
  useEffect(() => {
    if (!story) return;
    setProgress(0);
    setViewers(null);
    setComments(null);
    setTexto('');
    setPlacar(null);
    setRespostas(null);
    setPainelRespostas(false);
    if (!isMine && !story.viewedByMe) markStoryViewed(currentUser.id, story.id);
    if (story.sticker) {
      if (isMine) fetchRespostasStory(story.id).then(setRespostas);
      if (story.sticker.tipo === 'enquete' && (isMine || story.myAnswer?.opcao !== undefined)) placarEnquete(story.id).then(setPlacar);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [story?.id]);

  // Avanço automático das imagens (vídeos avançam ao terminar)
  useEffect(() => {
    if (!story || (story.mediaType === 'video' && !story.sharedPost) || parado) return;
    const started = Date.now() - (progress / 100) * IMAGE_DURATION_MS;
    const timer = setInterval(() => {
      const pct = Math.min(100, ((Date.now() - started) / IMAGE_DURATION_MS) * 100);
      setProgress(pct);
      if (pct >= 100) {
        clearInterval(timer);
        next();
      }
    }, 50);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [story?.id, parado]);

  useEffect(() => {
    if (parado) videoRef.current?.pause();
    else videoRef.current?.play().catch(() => undefined);
  }, [parado]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (digitando) return;
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') next();
      if (e.key === 'ArrowLeft') prev();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // Ao fechar, atualiza anéis de "não visto"
  useEffect(() => () => { refreshStories(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (!group || !story) return null;

  const reacao = story.id in minhaReacao ? minhaReacao[story.id] : story.myReaction;
  const marcados = story.tags.filter(t => !semMarcacao.has(`${story.id}:${t.userId}`));
  const meMarcaram = marcados.some(t => t.userId === currentUser.id);

  const handleDelete = async () => {
    if (!(await askConfirm({ title: 'Apagar story?', message: 'Ele deixa de aparecer para todos.', confirmLabel: 'Apagar', danger: true }))) return;
    const error = await deleteStory(story.id);
    if (error) notify(`Não foi possível apagar: ${error}`);
    await refreshStories();
    onClose();
  };

  const openViewers = async () => {
    const [lista, reacoes] = await Promise.all([fetchStoryViewers(story.id), fetchStoryReactions(story.id)]);
    setReacoesDosViewers(reacoes);
    setViewers(lista);
  };

  const openComments = async () => {
    setComments(await fetchStoryComments(story.id));
  };

  const reagir = async (emoji: string) => {
    const novo = reacao === emoji ? null : emoji;
    setMinhaReacao(m => ({ ...m, [story.id]: novo ?? undefined }));
    const error = await reagirAoStory(currentUser.id, story.id, novo);
    if (error) {
      setMinhaReacao(m => ({ ...m, [story.id]: reacao }));
      notify('Não foi possível reagir a este story.');
    }
  };

  const enviarComentario = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!texto.trim()) return;
    const error = await comentarNoStory(currentUser.id, story.id, texto);
    if (error) { notify(error); return; }
    setTexto('');
    setComments(await fetchStoryComments(story.id));
  };

  const apagarComentario = async (id: string) => {
    const error = await apagarComentarioDoStory(id);
    if (error) { notify('Não foi possível apagar o comentário.'); return; }
    setComments(c => c?.filter(x => x.id !== id) ?? null);
  };

  const tirarMarcacao = async () => {
    const error = await removerMarcacao(currentUser.id, story.id);
    if (error) { notify('Não foi possível tirar a marcação.'); return; }
    setSemMarcacao(s => new Set(s).add(`${story.id}:${currentUser.id}`));
    notify('Sua marcação foi removida.');
  };

  const shared = story.sharedPost;
  const resposta = minhaResposta[story.id] ?? story.myAnswer;

  const responder = async (r: { opcao: number } | { texto: string }) => {
    const id = story.id;
    setMinhaResposta(m => ({ ...m, [id]: 'opcao' in r ? { opcao: r.opcao } : { texto: r.texto.trim() } }));
    const error = await responderStory(currentUser.id, id, r);
    if (error) {
      setMinhaResposta(m => { const { [id]: _, ...resto } = m; return resto; });
      notify(error);
      return;
    }
    if ('opcao' in r) setPlacar(await placarEnquete(id));
    else notify('Resposta enviada.');
  };

  return (
    <div className="fixed inset-0 z-[70] bg-black flex items-center justify-center select-none">
      <div className="relative w-full h-full sm:max-w-[420px] sm:h-[92vh] sm:rounded-2xl overflow-hidden bg-zinc-950">

        {/* Barras de progresso */}
        <div className="absolute top-0 inset-x-0 z-20 flex gap-1 p-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
          {group.stories.map((s, i) => (
            <div key={s.id} className="flex-1 h-0.5 rounded-full bg-white/30 overflow-hidden">
              <div className="h-full bg-white" style={{ width: i < storyIndex ? '100%' : i === storyIndex ? `${progress}%` : '0%' }} />
            </div>
          ))}
        </div>

        {/* Cabeçalho */}
        <div className="absolute top-4 inset-x-0 z-20 px-3 pt-[env(safe-area-inset-top)] flex items-center justify-between">
          <button
            type="button"
            onClick={() => { onClose(); setSelectedProfileId(group.userId); }}
            className="flex items-center gap-2 cursor-pointer"
          >
            <img src={group.avatarUrl} alt="" className="w-8 h-8 rounded-full object-cover border border-white/40" />
            <span className="text-sm font-bold text-white drop-shadow">{group.username}</span>
            <span className="text-xs text-white/70">{story.createdAt}</span>
            {story.audience === 'connections' && <Users className="w-3.5 h-3.5 text-white/70" aria-label="Somente conexões" />}
          </button>
          <div className="flex items-center gap-1">
            {isMine && (
              <button type="button" onClick={handleDelete} className="p-2 text-white/80 hover:text-white cursor-pointer" aria-label="Apagar story">
                <Trash2 className="w-5 h-5" />
              </button>
            )}
            <button type="button" onClick={onClose} className="p-2 text-white/80 hover:text-white cursor-pointer" aria-label="Fechar">
              <X className="w-6 h-6" />
            </button>
          </div>
        </div>

        {/* Mídia */}
        {shared !== undefined ? (
          // Publicação levada ao story: cartão com a publicação e o autor
          <div className="w-full h-full flex items-center justify-center p-6 bg-[radial-gradient(120%_90%_at_20%_0%,#4a044e,#0b0614_70%)]">
            {shared ? (
              <div className="w-full max-w-[320px] rounded-2xl overflow-hidden bg-zinc-950 border border-white/10 shadow-2xl">
                <div className="flex items-center gap-2 px-3 py-2.5">
                  <img src={shared.avatarUrl} alt="" className="w-7 h-7 rounded-full object-cover" />
                  <span className="text-sm font-semibold text-white truncate">{shared.username}</span>
                </div>
                {shared.mediaUrl ? (
                  shared.mediaType === 'video'
                    ? <img src={posterOf(shared.mediaUrl)} alt="" className="w-full aspect-[4/5] object-cover bg-black" />
                    : <img src={shared.mediaUrl} alt={`Publicação de @${shared.username}`} className="w-full aspect-[4/5] object-cover bg-black" />
                ) : (
                  <p className="px-4 py-8 text-center text-lg font-semibold text-white leading-snug line-clamp-6">{shared.content}</p>
                )}
                {shared.mediaUrl && shared.content && <p className="px-3 py-2.5 text-[13px] text-zinc-200 line-clamp-2">{shared.content}</p>}
              </div>
            ) : (
              <p className="text-sm text-white/70 text-center">Esta publicação não está mais disponível.</p>
            )}
          </div>
        ) : story.mediaType === 'video' ? (
          <video
            ref={videoRef}
            key={story.id}
            src={story.mediaUrl}
            poster={posterOf(story.mediaUrl)}
            autoPlay
            playsInline
            disablePictureInPicture
            className="w-full h-full object-contain"
            onTimeUpdate={e => setProgress((e.currentTarget.currentTime / (e.currentTarget.duration || 1)) * 100)}
            onEnded={next}
          />
        ) : (
          <img key={story.id} src={story.mediaUrl} alt={story.caption ?? ''} className="w-full h-full object-contain" />
        )}

        {/* Zonas de toque: esquerda volta, direita avança, segurar pausa */}
        <div className="absolute inset-0 z-10 flex">
          {[prev, next].map((action, i) => (
            <button
              key={i}
              type="button"
              aria-label={i === 0 ? 'Story anterior' : 'Próximo story'}
              className={i === 0 ? 'w-1/3 h-full' : 'w-2/3 h-full'}
              onClick={() => { if (Date.now() - pressStartedAt.current < 250) action(); }}
              onPointerDown={() => { pressStartedAt.current = Date.now(); setPaused(true); }}
              onPointerUp={() => { setPaused(false); }}
              onPointerLeave={() => { setPaused(false); }}
            />
          ))}
        </div>

        {/* Enquete ou pergunta (acima das zonas de toque) */}
        {story.sticker && (
          <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 z-20 flex justify-center pointer-events-none [&>*]:pointer-events-auto">
            <AdesivoStory
              sticker={story.sticker}
              dono={isMine}
              placar={placar}
              minhaResposta={resposta}
              totalRespostas={respostas?.length ?? 0}
              onVotar={opcao => responder({ opcao })}
              onResponder={texto => responder({ texto })}
              onVerRespostas={() => setPainelRespostas(true)}
              onDigitando={setDigitando}
            />
          </div>
        )}

        {/* Legenda, marcações e ações */}
        <div className="absolute bottom-0 inset-x-0 z-20 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] bg-gradient-to-t from-black/85 to-transparent space-y-3">
          {shared && (
            <button
              type="button"
              onClick={() => { onClose(); setOpenPostId(shared.id); }}
              className="mx-auto flex items-center gap-1.5 px-4 py-2 rounded-full bg-white text-black text-xs font-bold cursor-pointer"
            >
              <Repeat2 className="w-4 h-4" /> Ver publicação
            </button>
          )}
          {story.caption && <p className="text-sm text-white text-center drop-shadow">{story.caption}</p>}
          {marcados.length > 0 && (
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {marcados.map(t => (
                <button
                  key={t.userId}
                  type="button"
                  onClick={() => { onClose(); setSelectedProfileId(t.userId); }}
                  className="px-2.5 py-1 rounded-full bg-white/15 text-xs font-semibold text-white cursor-pointer"
                >
                  @{t.username}
                </button>
              ))}
              {meMarcaram && (
                <button type="button" onClick={tirarMarcacao} className="px-2.5 py-1 rounded-full text-xs text-white/70 underline cursor-pointer">
                  Remover minha marcação
                </button>
              )}
            </div>
          )}

          {isMine ? (
            <div className="flex items-center justify-center gap-6">
              <button type="button" onClick={openViewers} className="flex items-center gap-1.5 text-xs font-semibold text-white/90 cursor-pointer">
                <Eye className="w-4 h-4" /> Quem viu e reagiu
              </button>
              <button type="button" onClick={openComments} className="flex items-center gap-1.5 text-xs font-semibold text-white/90 cursor-pointer">
                <MessageCircle className="w-4 h-4" /> Comentários
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-center gap-1" role="group" aria-label="Reagir ao story">
                {REACOES_STORY.map(emoji => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => reagir(emoji)}
                    aria-pressed={reacao === emoji}
                    aria-label={`Reagir com ${emoji}`}
                    className={`w-11 h-11 rounded-full text-2xl flex items-center justify-center cursor-pointer transition-transform active:scale-90 ${reacao === emoji ? 'bg-white/25 scale-110' : 'hover:bg-white/10'}`}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
              <form onSubmit={enviarComentario} className="flex items-center gap-2">
                <input
                  type="text"
                  value={texto}
                  maxLength={300}
                  onChange={e => setTexto(e.target.value)}
                  onFocus={() => setDigitando(true)}
                  onBlur={() => setDigitando(false)}
                  placeholder="Comentar no story..."
                  aria-label="Comentar no story"
                  className="flex-1 min-w-0 px-4 py-2.5 rounded-full bg-black/40 border border-white/40 text-sm text-white placeholder:text-white/60 focus:outline-none focus:border-white"
                />
                {texto.trim() ? (
                  <button type="submit" className="w-11 h-11 shrink-0 rounded-full flex items-center justify-center text-white cursor-pointer" aria-label="Publicar comentário">
                    <Send className="w-5 h-5" />
                  </button>
                ) : (
                  <>
                    <button type="button" onClick={openComments} className="w-11 h-11 shrink-0 rounded-full flex items-center justify-center text-white cursor-pointer" aria-label="Ver comentários">
                      <MessageCircle className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => { onClose(); startOrOpenConversation(group.userId); }}
                      className="h-11 px-3 shrink-0 rounded-full border border-white/40 text-xs text-white/90 cursor-pointer"
                    >
                      Mensagem
                    </button>
                  </>
                )}
              </form>
            </>
          )}
        </div>

        {/* Quem visualizou (e a reação de cada um) */}
        {viewers && (
          <div className="absolute inset-x-0 bottom-0 z-30 max-h-[60%] bg-painel rounded-t-3xl p-4 overflow-y-auto">
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-sm font-bold text-white">
                {viewers.length} visualizaç{viewers.length === 1 ? 'ão' : 'ões'}
                {reacoesDosViewers.size > 0 && <span className="font-normal text-zinc-400"> · {reacoesDosViewers.size} reaç{reacoesDosViewers.size === 1 ? 'ão' : 'ões'}</span>}
              </h4>
              <button type="button" onClick={() => setViewers(null)} className="p-1 text-zinc-400 cursor-pointer" aria-label="Fechar lista">
                <X className="w-5 h-5" />
              </button>
            </div>
            {viewers.length === 0 && <p className="text-xs text-zinc-400">Ninguém viu ainda.</p>}
            <div className="space-y-2.5">
              {viewers.map(v => (
                <div key={v.id} className="flex items-center gap-2.5">
                  <img src={v.avatarUrl} alt="" className="w-8 h-8 rounded-full object-cover" />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold text-white truncate">{v.displayName}</p>
                    <p className="text-[10px] text-zinc-400">@{v.username} • {v.viewedAt}</p>
                  </div>
                  {reacoesDosViewers.get(v.id) && <span className="text-xl" aria-label={`Reagiu com ${reacoesDosViewers.get(v.id)}`}>{reacoesDosViewers.get(v.id)}</span>}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Respostas da enquete/pergunta (só o dono) */}
        {painelRespostas && story.sticker && (
          <div className="absolute inset-x-0 bottom-0 z-30 max-h-[60%] bg-painel rounded-t-3xl p-4 overflow-y-auto">
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-sm font-bold text-white">
                {story.sticker.tipo === 'enquete' ? 'Votos' : 'Respostas'} · {respostas?.length ?? 0}
              </h4>
              <button type="button" onClick={() => setPainelRespostas(false)} className="p-1 text-zinc-400 cursor-pointer" aria-label="Fechar respostas">
                <X className="w-5 h-5" />
              </button>
            </div>
            {!respostas?.length && <p className="text-xs text-zinc-400">Ninguém respondeu ainda.</p>}
            <div className="space-y-3">
              {respostas?.map(r => (
                <div key={r.userId} className="flex items-start gap-2.5">
                  <img src={r.avatarUrl} alt="" className="w-8 h-8 rounded-full object-cover" />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold text-white truncate">@{r.username}</p>
                    <p className="text-[13px] text-zinc-200 break-words">
                      {story.sticker!.tipo === 'enquete' && r.opcao !== undefined ? `Votou em “${story.sticker!.opcoes[r.opcao]}”` : r.texto}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => { onClose(); startOrOpenConversation(r.userId); }}
                    className="h-8 px-3 shrink-0 rounded-full border border-white/20 text-[11px] font-semibold text-white/90 cursor-pointer"
                  >
                    Mensagem
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Comentários do story */}
        {comments && (
          <div className="absolute inset-x-0 bottom-0 z-30 max-h-[65%] bg-painel rounded-t-3xl p-4 flex flex-col">
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-sm font-bold text-white">{comments.length} comentário{comments.length === 1 ? '' : 's'}</h4>
              <button type="button" onClick={() => setComments(null)} className="p-1 text-zinc-400 cursor-pointer" aria-label="Fechar comentários">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto space-y-3">
              {comments.length === 0 && <p className="text-xs text-zinc-400">{isMine ? 'Ninguém comentou ainda.' : 'Seja o primeiro a comentar.'}</p>}
              {comments.map(c => (
                <div key={c.id} className="flex items-start gap-2.5">
                  <img src={c.avatarUrl} alt="" className="w-8 h-8 rounded-full object-cover" />
                  <div className="flex-1 min-w-0">
                    <p className="text-[13px] text-zinc-100 break-words"><b className="text-white">{c.username}</b> {c.content}</p>
                    <p className="text-[10px] text-zinc-500">{c.createdAt}</p>
                  </div>
                  {(isMine || c.userId === currentUser.id) && (
                    <button type="button" onClick={() => apagarComentario(c.id)} className="p-1 text-zinc-500 hover:text-rose-400 cursor-pointer" aria-label="Apagar comentário">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
            {!isMine && (
              <form onSubmit={enviarComentario} className="mt-3 flex items-center gap-2">
                <input
                  type="text"
                  value={texto}
                  maxLength={300}
                  onChange={e => setTexto(e.target.value)}
                  placeholder="Escreva um comentário..."
                  aria-label="Escreva um comentário"
                  className="flex-1 min-w-0 px-3.5 py-2.5 bg-zinc-900/80 border border-purple-900/30 rounded-full text-sm text-zinc-100 focus:outline-none focus:border-purple-500"
                />
                <button type="submit" disabled={!texto.trim()} className="w-11 h-11 shrink-0 rounded-full flex items-center justify-center text-fuchsia-400 disabled:opacity-40 cursor-pointer" aria-label="Publicar comentário">
                  <Send className="w-5 h-5" />
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
