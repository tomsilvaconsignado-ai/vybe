import React, { useEffect, useState } from 'react';
import { X, Repeat2, CircleDashed, Send, Globe, Users } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Post } from '../../types';
import { podeRepostar } from '../../lib/repost';
import { notify } from '../common/Feedback';

// Compartilhar uma publicação: repostar no meu perfil, colocar no meu story ou enviar para fora do Vybelog.
// Só aparece o que a publicação permite (pública, fora de comunidade, repost liberado pelo autor).

type Modo = 'menu' | 'perfil' | 'story';

export const RepostSheet: React.FC<{ post: Post; onClose: () => void; onShareOutside: () => void }> = ({ post, onClose, onShareOutside }) => {
  const { currentUser, repostPost, sharePostToStory } = useApp();
  const pode = podeRepostar(post, currentUser.id);
  const [modo, setModo] = useState<Modo>('menu');
  const [texto, setTexto] = useState('');
  const [audience, setAudience] = useState<'all' | 'connections'>('all');
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [onClose]);

  const concluir = async () => {
    setEnviando(true);
    const erro = modo === 'perfil' ? await repostPost(post, texto) : await sharePostToStory(post, texto, audience);
    setEnviando(false);
    if (erro) { notify(erro); return; }
    notify(modo === 'perfil' ? 'Repostado no seu perfil.' : 'Publicado no seu story.');
    onClose();
  };

  const opcao = 'w-full min-h-[52px] px-4 py-3 rounded-2xl bg-white/[0.04] hover:bg-white/[0.08] text-left flex items-center gap-3 cursor-pointer';

  return (
    <div className="modal-overlay fixed inset-0 z-[70] bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Compartilhar publicação"
        className="w-full sm:max-w-sm bg-painel border border-purple-800/40 rounded-t-3xl sm:rounded-3xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-3"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-white">
            {modo === 'menu' ? 'Compartilhar' : modo === 'perfil' ? 'Repostar no seu perfil' : 'Colocar no seu story'}
          </h3>
          <button type="button" onClick={onClose} className="p-1 text-zinc-400 hover:text-white cursor-pointer" aria-label="Fechar">
            <X className="w-5 h-5" />
          </button>
        </div>

        {modo === 'menu' && (
          <div className="space-y-2">
            {pode.perfil && (
              <button type="button" className={opcao} onClick={() => setModo('perfil')}>
                <Repeat2 className="w-5 h-5 text-fuchsia-400 shrink-0" />
                <span>
                  <span className="block text-sm font-semibold text-white">Repostar no meu perfil</span>
                  <span className="block text-xs text-zinc-400">Aparece para quem segue você, com o nome de @{post.user.username}.</span>
                </span>
              </button>
            )}
            {pode.story && (
              <button type="button" className={opcao} onClick={() => setModo('story')}>
                <CircleDashed className="w-5 h-5 text-fuchsia-400 shrink-0" />
                <span>
                  <span className="block text-sm font-semibold text-white">Colocar no meu story</span>
                  <span className="block text-xs text-zinc-400">Fica 24 horas. Dá para marcar pessoas com @.</span>
                </span>
              </button>
            )}
            <button type="button" className={opcao} onClick={() => { onClose(); onShareOutside(); }}>
              <Send className="w-5 h-5 text-fuchsia-400 shrink-0" />
              <span>
                <span className="block text-sm font-semibold text-white">Enviar por WhatsApp e outros</span>
                <span className="block text-xs text-zinc-400">Manda o link da publicação.</span>
              </span>
            </button>
            {!pode.perfil && !pode.story && (
              <p className="text-xs text-zinc-500 px-1">
                {post.visibility !== 'public' || post.communityId ? 'Publicações só para conexões ou de comunidade não podem ser repostadas.' : 'O autor desligou o repost desta publicação.'}
              </p>
            )}
          </div>
        )}

        {modo !== 'menu' && (
          <div className="space-y-3">
            <textarea
              value={texto}
              onChange={e => setTexto(e.target.value)}
              maxLength={modo === 'perfil' ? 500 : 200}
              rows={3}
              autoFocus
              placeholder={modo === 'perfil' ? 'Diga algo sobre a publicação (opcional)' : 'Legenda (opcional). Use @usuario para marcar alguém.'}
              className="w-full px-3.5 py-2.5 bg-zinc-900/80 border border-purple-900/30 rounded-xl text-sm text-zinc-100 focus:outline-none focus:border-purple-500 resize-none"
            />
            {modo === 'story' && (
              <div className="grid grid-cols-2 gap-2">
                {([
                  { id: 'all', label: 'Todos os membros', icon: Globe },
                  { id: 'connections', label: 'Só conexões', icon: Users }
                ] as const).map(opt => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAudience(opt.id)}
                    aria-pressed={audience === opt.id}
                    className={`py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                      audience === opt.id ? 'bg-purple-950 border-purple-500 text-white' : 'bg-zinc-900/40 border-zinc-800 text-zinc-400'
                    }`}
                  >
                    <opt.icon className="w-3.5 h-3.5" />
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
            <div className="flex gap-2">
              <button type="button" onClick={() => setModo('menu')} className="flex-1 py-3 rounded-xl text-sm text-zinc-300 bg-white/[0.05] cursor-pointer">
                Voltar
              </button>
              <button
                type="button"
                onClick={concluir}
                disabled={enviando}
                className="flex-[2] py-3 rounded-xl font-bold text-sm text-white bg-gradient-to-r from-fuchsia-600 via-pink-600 to-orange-600 disabled:opacity-50 cursor-pointer"
              >
                {enviando ? 'Enviando...' : modo === 'perfil' ? 'Repostar' : 'Publicar no story'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
