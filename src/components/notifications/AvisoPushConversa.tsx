// Pedido de notificação na hora em que faz sentido: logo depois de a pessoa mandar uma mensagem.
// "Quer saber quando Fulano responder?" — quem só vê o valor depois de conversar ativa muito mais.
// Respeita "Não perguntar mais" do convite geral (PushInvite); fechar aqui pausa por 3 dias.
import React, { useEffect, useState } from 'react';
import { BellRing, Share, X } from 'lucide-react';
import { notify } from '../common/Feedback';
import { ativarPush, situacaoPush, type SituacaoPush } from '../../lib/push';

const CHAVE_GERAL = 'vybe.push.convite';
const CHAVE = 'vybe.push.conversa';
const PAUSA_MS = 3 * 86_400_000;

const ler = (k: string): Record<string, unknown> => { try { return JSON.parse(localStorage.getItem(k) ?? '{}'); } catch { return {}; } };
const gravar = (k: string, v: Record<string, unknown>) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sem armazenamento */ } };

export const AvisoPushConversa: React.FC<{ nome: string }> = ({ nome }) => {
  const [situacao, setSituacao] = useState<SituacaoPush | null>(null);
  const [fechado, setFechado] = useState(() => {
    const geral = ler(CHAVE_GERAL), proprio = ler(CHAVE);
    return geral.nunca === true || (typeof proprio.pausadoAte === 'number' && proprio.pausadoAte > Date.now());
  });
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    if (fechado) return;
    let vivo = true;
    situacaoPush().then((s) => { if (vivo) setSituacao(s); }).catch(() => {});
    return () => { vivo = false; };
  }, [fechado]);

  if (fechado || (situacao !== 'desativado' && situacao !== 'ios_instalar')) return null;

  const fechar = () => { gravar(CHAVE, { pausadoAte: Date.now() + PAUSA_MS }); setFechado(true); };
  const ativar = async () => {
    setOcupado(true);
    try {
      await ativarPush();
      notify('Pronto! Você vai saber na hora quando responderem.', 'success');
      gravar(CHAVE_GERAL, { ...ler(CHAVE_GERAL), nunca: true });
      setFechado(true);
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Não foi possível ativar as notificações.', 'error');
      if (typeof Notification !== 'undefined' && Notification.permission === 'denied') fechar();
    } finally { setOcupado(false); }
  };
  const primeiroNome = nome.split(' ')[0] || 'a pessoa';

  return (
    <div className="shrink-0 mx-3 my-2 px-3.5 py-3 rounded-2xl bg-gradient-to-r from-fuchsia-900/40 to-rose-900/30 border border-fuchsia-700/40 flex items-start gap-3" role="status">
      <BellRing className="w-5 h-5 text-fuchsia-300 shrink-0 mt-0.5" />
      <div className="flex-1 min-w-0 text-xs leading-relaxed text-zinc-200">
        <b className="text-white">Quer saber quando {primeiroNome} responder?</b>
        {situacao === 'ios_instalar' ? (
          <span className="block text-zinc-300">
            No iPhone: toque em <Share className="inline w-3.5 h-3.5 -mt-0.5" /> Compartilhar → <b>Adicionar à Tela de Início</b>, abra o Vybelog pelo ícone e ative os avisos.
          </span>
        ) : (
          <span className="block text-zinc-300">Ative os avisos deste aparelho. São discretos: nada aparece na tela bloqueada.</span>
        )}
        {situacao === 'desativado' && (
          <button type="button" disabled={ocupado} onClick={ativar}
            className="mt-2 px-4 py-1.5 rounded-full text-xs font-bold text-white bg-gradient-to-r from-fuchsia-600 to-rose-600 hover:brightness-110 disabled:opacity-60 cursor-pointer">
            {ocupado ? 'Ativando…' : 'Ativar avisos'}
          </button>
        )}
      </div>
      <button type="button" onClick={fechar} aria-label="Agora não" className="w-7 h-7 shrink-0 rounded-full flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer">
        <X className="w-4 h-4" />
      </button>
    </div>
  );
};
