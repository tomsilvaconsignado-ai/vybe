import React, { useState } from 'react';
import { Send, MessageCircleQuestion } from 'lucide-react';
import { StorySticker } from '../../types';

interface Props {
  sticker: StorySticker;
  /** prévia no criador: só mostra, sem tocar */
  previa?: boolean;
  /** dono do story: vê o placar e o botão das respostas */
  dono?: boolean;
  /** votos [opção 0, opção 1] (dono ou quem já votou) */
  placar?: [number, number] | null;
  minhaResposta?: { opcao?: number; texto?: string };
  totalRespostas?: number;
  onVotar?: (opcao: number) => void;
  onResponder?: (texto: string) => void;
  onVerRespostas?: () => void;
  /** o story para enquanto a pessoa digita */
  onDigitando?: (sim: boolean) => void;
}

const pct = (n: number, total: number) => (total ? Math.round((n / total) * 100) : 0);

/** Enquete (2 opções) ou caixa de pergunta por cima do story */
export const AdesivoStory: React.FC<Props> = ({
  sticker, previa = false, dono = false, placar, minhaResposta, totalRespostas = 0, onVotar, onResponder, onVerRespostas, onDigitando
}) => {
  const [texto, setTexto] = useState('');
  const [editando, setEditando] = useState(false);

  if (sticker.tipo === 'enquete') {
    const votou = minhaResposta?.opcao !== undefined;
    const mostraPlacar = !previa && (dono || votou) && !!placar;
    const total = placar ? placar[0] + placar[1] : 0;
    return (
      <div className="w-[min(86%,300px)] rounded-2xl bg-white/95 shadow-2xl p-3.5 space-y-2.5 text-center" onClick={e => e.stopPropagation()}>
        <p className="text-[15px] font-extrabold text-zinc-900 leading-snug break-words">{sticker.pergunta}</p>
        {sticker.opcoes.map((op, i) => {
          const minha = minhaResposta?.opcao === i;
          return mostraPlacar ? (
            <button
              key={i}
              type="button"
              disabled={dono}
              onClick={() => !minha && onVotar?.(i)}
              aria-label={`${op}: ${pct(placar![i], total)}%${minha ? ' (seu voto)' : ''}`}
              className={`relative w-full h-11 rounded-xl overflow-hidden bg-zinc-200 text-left ${dono ? '' : 'cursor-pointer'}`}
            >
              <span className={`absolute inset-y-0 left-0 transition-[width] duration-500 ${minha ? 'fundo-neon' : 'bg-zinc-300'}`} style={{ width: `${pct(placar![i], total)}%` }} />
              <span className="relative flex items-center justify-between px-3.5 text-[14px] font-bold text-zinc-900">
                <span className={`truncate ${minha ? 'text-white' : ''}`}>{op}</span>
                <span>{pct(placar![i], total)}%</span>
              </span>
            </button>
          ) : (
            <button
              key={i}
              type="button"
              disabled={previa || dono}
              onClick={() => onVotar?.(i)}
              className="w-full h-11 rounded-xl bg-zinc-200 hover:bg-zinc-300 text-[14px] font-bold text-zinc-900 truncate px-3 cursor-pointer disabled:cursor-default"
            >
              {op}
            </button>
          );
        })}
        {mostraPlacar && <p className="text-[11px] font-semibold text-zinc-500">{total} voto{total === 1 ? '' : 's'}</p>}
        {dono && !previa && total > 0 && (
          <button type="button" onClick={onVerRespostas} className="text-[12px] font-bold text-fuchsia-600 cursor-pointer">Ver quem votou</button>
        )}
      </div>
    );
  }

  const respondida = minhaResposta?.texto !== undefined && !editando;
  const enviar = (e: React.FormEvent) => {
    e.preventDefault();
    if (!texto.trim()) return;
    onResponder?.(texto);
    setTexto('');
    setEditando(false);
    onDigitando?.(false);
    (document.activeElement as HTMLElement | null)?.blur();
  };
  return (
    <div className="w-[min(86%,300px)] rounded-2xl overflow-hidden bg-white/95 shadow-2xl text-center" onClick={e => e.stopPropagation()}>
      <div className="fundo-neon px-4 py-3">
        <MessageCircleQuestion className="w-5 h-5 text-white mx-auto mb-1" aria-hidden />
        <p className="text-[15px] font-extrabold text-white leading-snug break-words">{sticker.pergunta}</p>
      </div>
      <div className="p-3">
        {dono && !previa ? (
          <button type="button" onClick={onVerRespostas} className="w-full h-11 rounded-xl bg-zinc-200 text-[14px] font-bold text-zinc-900 cursor-pointer">
            {totalRespostas ? `Ver ${totalRespostas} resposta${totalRespostas === 1 ? '' : 's'}` : 'Ninguém respondeu ainda'}
          </button>
        ) : respondida ? (
          <div className="space-y-1">
            <p className="text-[13px] text-zinc-500">Sua resposta foi enviada</p>
            <p className="text-[14px] font-semibold text-zinc-900 break-words">“{minhaResposta!.texto}”</p>
            <button type="button" onClick={() => setEditando(true)} className="text-[12px] font-bold text-fuchsia-600 cursor-pointer">Mudar resposta</button>
          </div>
        ) : (
          <form onSubmit={enviar} className="flex items-center gap-2">
            <input
              type="text"
              value={texto}
              maxLength={300}
              disabled={previa}
              onChange={e => setTexto(e.target.value)}
              onFocus={() => onDigitando?.(true)}
              onBlur={() => onDigitando?.(false)}
              placeholder="Responda aqui..."
              aria-label={`Responder: ${sticker.pergunta}`}
              className="flex-1 min-w-0 h-11 px-3.5 rounded-xl bg-zinc-200 text-[14px] text-zinc-900 placeholder:text-zinc-500 focus:outline-none"
            />
            {texto.trim() && (
              <button type="submit" className="w-11 h-11 shrink-0 rounded-xl fundo-neon text-white flex items-center justify-center cursor-pointer" aria-label="Enviar resposta">
                <Send className="w-4 h-4" />
              </button>
            )}
          </form>
        )}
      </div>
    </div>
  );
};
