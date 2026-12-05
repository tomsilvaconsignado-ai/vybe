// Ao vivo: sites parceiros de live cam. As transmissões acontecem no site do parceiro, em outra aba.
import React, { useEffect, useMemo, useState } from 'react';
import { ExternalLink, Info, Loader2, Radio, Video } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { carregarParceiros, registrarClique } from '../../lib/aoVivoApi';
import type { Parceiro } from '../../lib/aoVivo';
import { fontesDosParceiros } from '../../lib/fontesAoVivo';
import { VitrineSalas } from './VitrineSalas';

export const AoVivoView: React.FC = () => {
  const { setActiveTab } = useApp();
  const [parceiros, setParceiros] = useState<Parceiro[] | null>(null);
  useEffect(() => { carregarParceiros().then(setParceiros); }, []);
  // uma vitrine para cada site com lista de salas (Chaturbate, CAM4)
  const fontes = useMemo(() => fontesDosParceiros(parceiros ?? []), [parceiros]);

  return (
    <div className="max-w-2xl mx-auto px-4 pt-4 sm:pt-6 pb-10 space-y-5">
      <div className="flex items-center gap-3">
        <span className="w-11 h-11 rounded-2xl fundo-neon flex items-center justify-center shrink-0"><Radio className="w-5 h-5 text-white" /></span>
        <div>
          <h1 className="text-[22px] font-extrabold tracking-tight text-white">Ao vivo</h1>
          <p className="text-sm text-zinc-400">Transmissões de live cam nos sites parceiros do Vybelog.</p>
        </div>
      </div>

      <p className="flex gap-2.5 p-3.5 rounded-2xl bg-white/[0.04] border border-white/[0.06] text-[13px] text-zinc-300 leading-snug">
        <Info className="w-4 h-4 text-fuchsia-300 shrink-0 mt-0.5" />
        As transmissões acontecem no site do parceiro, que abre em uma nova aba. O Vybelog não controla o conteúdo desses
        sites, e cada um pode pedir a própria verificação de idade.
      </p>

      {fontes.map(f => <VitrineSalas key={f.parceiro} fonte={f} />)}

      {parceiros && parceiros.length > 0 && <h2 className="text-base font-bold text-white pt-2">Sites parceiros</h2>}
      {parceiros === null && <div className="py-12 flex justify-center"><Loader2 className="w-6 h-6 text-zinc-500 animate-spin" /></div>}
      {parceiros?.length === 0 && <p className="py-10 text-center text-sm text-zinc-400">Nenhum parceiro disponível no momento.</p>}

      <ul className="space-y-3">
        {parceiros?.map(p => (
          <li key={p.id} className="p-5 bg-painel border border-purple-900/30 rounded-3xl space-y-3">
            <div className="flex items-center gap-2">
              <span className="relative flex w-2.5 h-2.5" aria-hidden>
                <span className="absolute inline-flex w-full h-full rounded-full bg-rose-500 opacity-60 animate-ping motion-reduce:animate-none" />
                <span className="relative inline-flex w-2.5 h-2.5 rounded-full bg-rose-500" />
              </span>
              <h2 className="text-base font-bold text-white">{p.nome}</h2>
            </div>
            {p.descricao && <p className="text-sm text-zinc-400 leading-snug">{p.descricao}</p>}
            <a
              href={p.url}
              target="_blank"
              rel="noopener noreferrer nofollow"
              onClick={() => registrarClique(p.id)}
              className="w-full py-3 rounded-xl font-bold text-sm text-white fundo-neon flex items-center justify-center gap-2"
            >
              Abrir {p.nome}<ExternalLink className="w-4 h-4" aria-hidden />
            </a>
          </li>
        ))}
      </ul>

      <button
        type="button"
        onClick={() => setActiveTab('connections')}
        className="w-full p-4 rounded-3xl border border-white/[0.08] hover:bg-white/[0.03] flex items-center gap-3 text-left cursor-pointer"
      >
        <Video className="w-5 h-5 text-fuchsia-300 shrink-0" />
        <span className="min-w-0">
          <span className="block text-sm font-semibold text-white">Prefere algo a dois?</span>
          <span className="block text-[13px] text-zinc-400">Faça uma videochamada privada com uma das suas conexões.</span>
        </span>
      </button>
    </div>
  );
};
