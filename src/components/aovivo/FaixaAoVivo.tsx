// Faixa "Ao vivo agora" no meio das listas (pessoas do Descobrir, feed da tela inicial):
// salas dos sites parceiros em rolagem lateral, com atalho para a aba Ao vivo.
import React from 'react';
import { ChevronRight } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { Sala } from '../../lib/aoVivo';
import { CartaoAoVivo } from './CartaoAoVivo';

export const FaixaAoVivo: React.FC<{ salas: Sala[]; className?: string }> = ({ salas, className = '' }) => {
  const { setActiveTab } = useApp();
  if (salas.length === 0) return null;
  return (
    <section className={`min-w-0 max-w-full p-4 rounded-3xl bg-painel border border-rose-900/40 ${className}`} aria-label="Ao vivo agora">
      <div className="flex items-center justify-between gap-3 mb-3">
        <h3 className="text-sm font-bold text-white flex items-center gap-2">
          <span className="relative flex w-2.5 h-2.5" aria-hidden>
            <span className="absolute inline-flex w-full h-full rounded-full bg-rose-500 opacity-60 animate-ping motion-reduce:animate-none" />
            <span className="relative inline-flex w-2.5 h-2.5 rounded-full bg-rose-500" />
          </span>
          Ao vivo agora
        </h3>
        <button type="button" onClick={() => setActiveTab('ao-vivo')} className="text-[13px] font-semibold text-rose-300 hover:text-rose-200 flex items-center gap-0.5 cursor-pointer">
          Ver todas<ChevronRight className="w-4 h-4" aria-hidden />
        </button>
      </div>
      <div className="flex gap-3 overflow-x-auto no-scrollbar -mx-1 px-1 pb-1">
        {salas.map(s => <CartaoAoVivo key={s.parceiro + '-' + s.usuario} sala={s} />)}
      </div>
    </section>
  );
};
