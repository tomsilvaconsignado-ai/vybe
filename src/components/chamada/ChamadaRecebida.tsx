// Alguém está chamando: foto, nome, atender ou recusar. Toca um som simples e vibra.
import React, { useEffect } from 'react';
import { Phone, PhoneOff, Video } from 'lucide-react';
import type { Pessoa } from './ChamadaProvider';

function tocarToque(): () => void {
  let ctx: AudioContext | null = null;
  try { ctx = new AudioContext(); } catch { return () => {}; }
  const bip = () => {
    if (!ctx) return;
    for (const atraso of [0, 0.25]) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.12, ctx.currentTime + atraso);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + atraso + 0.2);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + atraso);
      o.stop(ctx.currentTime + atraso + 0.2);
    }
    navigator.vibrate?.([300, 150, 300]);
  };
  bip();
  const t = window.setInterval(bip, 2000);
  return () => { window.clearInterval(t); navigator.vibrate?.(0); ctx?.close(); };
}

export const ChamadaRecebida: React.FC<{ pessoa: Pessoa; onAtender: () => void; onRecusar: () => void }> = ({ pessoa, onAtender, onRecusar }) => {
  useEffect(() => tocarToque(), []);
  return (
    <div className="fixed inset-x-0 top-0 z-[95] p-3 flex justify-center" role="alertdialog" aria-labelledby="chamada-de" aria-live="assertive">
      <div className="w-full max-w-sm bg-painel/95 backdrop-blur-md border border-fuchsia-700/40 rounded-3xl p-4 shadow-2xl flex items-center gap-3">
        {pessoa.avatarUrl
          ? <img src={pessoa.avatarUrl} alt="" className="w-12 h-12 rounded-full object-cover" />
          : <span className="w-12 h-12 rounded-full fundo-neon flex items-center justify-center text-white font-bold">{pessoa.displayName.charAt(0)}</span>}
        <div className="min-w-0 flex-1">
          <p id="chamada-de" className="text-sm font-bold text-white truncate">{pessoa.displayName}</p>
          <p className="text-xs text-zinc-400 flex items-center gap-1"><Video className="w-3.5 h-3.5" />Videochamada</p>
        </div>
        <button type="button" onClick={onRecusar} className="w-11 h-11 rounded-full bg-rose-600 hover:bg-rose-500 flex items-center justify-center cursor-pointer" aria-label="Recusar">
          <PhoneOff className="w-5 h-5 text-white" />
        </button>
        <button type="button" onClick={onAtender} className="w-11 h-11 rounded-full bg-emerald-600 hover:bg-emerald-500 flex items-center justify-center cursor-pointer" aria-label="Atender">
          <Phone className="w-5 h-5 text-white" />
        </button>
      </div>
    </div>
  );
};
