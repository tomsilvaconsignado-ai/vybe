// Novidade: videochamada. Aparece uma vez por conta (guardado no aparelho), alguns segundos depois de
// entrar, explicando o que é preciso para usar. Some de vez ao fechar ou ao tocar no botão.
import React, { useEffect, useState } from 'react';
import { Lock, ShieldCheck, UserPlus, Video, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { minhaVerificacao } from '../../lib/verificacaoIdade';
import { marcarConviteAberto } from '../../lib/janelas';

const chave = (uid: string) => `vybe.novidade.videochamada.${uid}`;
const jaViu = (uid: string) => { try { return localStorage.getItem(chave(uid)) === '1'; } catch { return true; } };
const marcarVisto = (uid: string) => { try { localStorage.setItem(chave(uid), '1'); } catch { /* sem armazenamento */ } };

export const NovidadeVideochamada: React.FC = () => {
  const { currentUser, isLoggedIn, setActiveTab } = useApp();
  const [aberta, setAberta] = useState(false);
  const [verificada, setVerificada] = useState(false);
  const uid = isLoggedIn ? currentUser.id : '';

  useEffect(() => {
    if (!uid || jaViu(uid)) return;
    let cancelado = false;
    const t = window.setTimeout(async () => {
      const v = await minhaVerificacao();
      if (cancelado || jaViu(uid)) return;
      setVerificada(v?.status === 'aprovada');
      setAberta(true);
      marcarConviteAberto(true);
    }, 4000);
    return () => { cancelado = true; window.clearTimeout(t); };
  }, [uid]);

  if (!aberta) return null;

  const fechar = () => { marcarVisto(uid); setAberta(false); marcarConviteAberto(false); };
  const passos = [
    { icone: UserPlus, titulo: 'Conecte-se com a pessoa', texto: 'A videochamada é só entre conexões: um pede a conexão e o outro aceita.' },
    { icone: ShieldCheck, titulo: 'Verifique sua idade uma vez', texto: 'Em Configurações, com foto do documento e uma selfie. A outra pessoa também precisa estar verificada.' },
    { icone: Video, titulo: 'Toque na câmera', texto: 'O botão de câmera aparece na conversa e no perfil das suas conexões.' }
  ];

  return (
    <div className="modal-overlay fixed inset-0 z-[75] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="novidade-titulo">
      <div className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-painel border border-purple-800/40 rounded-3xl p-6 space-y-5 relative">
        <button type="button" onClick={fechar} className="absolute top-4 right-4 text-zinc-400 hover:text-white cursor-pointer" aria-label="Fechar">
          <X className="w-5 h-5" />
        </button>

        <div className="space-y-3 pr-6">
          <span className="w-12 h-12 rounded-2xl fundo-neon flex items-center justify-center"><Video className="w-6 h-6 text-white" /></span>
          <div>
            <p className="text-xs font-semibold text-fuchsia-300">Novidade</p>
            <h2 id="novidade-titulo" className="text-xl font-extrabold text-white leading-tight">Videochamada com suas conexões</h2>
          </div>
          <p className="text-sm text-zinc-300 leading-relaxed">Agora você pode conversar por vídeo, ao vivo, com quem já está conectado com você no Vybelog.</p>
        </div>

        <ol className="space-y-3">
          {passos.map((p, i) => (
            <li key={p.titulo} className="flex gap-3">
              <span className="w-8 h-8 rounded-full bg-white/[0.07] text-fuchsia-200 text-sm font-bold flex items-center justify-center shrink-0">{i + 1}</span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-white">{p.titulo}</span>
                <span className="block text-[13px] text-zinc-400 leading-snug">{p.texto}</span>
              </span>
            </li>
          ))}
        </ol>

        <p className="flex gap-2.5 p-3 rounded-2xl bg-white/[0.04] text-[12px] text-zinc-300 leading-snug">
          <Lock className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
          A chamada vai direto de um aparelho para o outro e não é gravada. Você pode recusar, desligar ou denunciar a qualquer momento.
        </p>

        <div className="space-y-2">
          {verificada ? (
            <button type="button" onClick={fechar} className="w-full py-3 rounded-xl font-bold text-sm text-white fundo-neon cursor-pointer">Entendi</button>
          ) : (
            <>
              <button type="button" onClick={() => { fechar(); setActiveTab('settings'); }} className="w-full py-3 rounded-xl font-bold text-sm text-white fundo-neon cursor-pointer">Verificar minha idade</button>
              <button type="button" onClick={fechar} className="w-full py-2.5 rounded-xl text-sm font-semibold text-zinc-300 hover:bg-white/[0.06] cursor-pointer">Agora não</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
