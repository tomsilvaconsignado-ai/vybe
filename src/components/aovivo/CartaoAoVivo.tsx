// Cartão de sala ao vivo do tamanho dos cartões de perfil (faixas do Descobrir). Abre no Chaturbate.
import React, { useEffect, useState } from 'react';
import { Eye } from 'lucide-react';
import { carregarParceiros, registrarClique } from '../../lib/aoVivoApi';
import { campanhaDoLink, enderecoDasSalas, salasValidas, type Sala } from '../../lib/aoVivo';

const milhar = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1).replace('.', ',')} mil` : String(n));

/** Até `max` salas populares da América do Sul agora (vazio se o Chaturbate não responder) */
export function useSalasAoVivo(max: number): Sala[] {
  const [salas, setSalas] = useState<Sala[]>([]);
  useEffect(() => {
    let ativo = true;
    (async () => {
      const cb = (await carregarParceiros()).find(p => p.id === 'chaturbate');
      const campanha = cb ? campanhaDoLink(cb.url) : null;
      if (!campanha) return;
      const r = await fetch(enderecoDasSalas(campanha, { genero: null, sulAmerica: true, pagina: 0, porPagina: max * 2 }));
      if (!r.ok) return;
      const lista = salasValidas(await r.json());
      if (ativo) setSalas(lista.slice(0, max));
    })().catch(() => {});
    return () => { ativo = false; };
  }, [max]);
  return salas;
}

export const CartaoAoVivo: React.FC<{ sala: Sala }> = ({ sala }) => {
  const [versao] = useState(() => Math.floor(Date.now() / 60000));
  return (
    <a href={sala.link} target="_blank" rel="noopener noreferrer nofollow" onClick={() => registrarClique('chaturbate')} className="shrink-0 w-28 text-left group block">
      <span className="relative block w-28 h-36 rounded-2xl overflow-hidden bg-zinc-900 border border-rose-700/50 group-hover:border-rose-500 transition-colors">
        <img src={`${sala.imagem}?v=${versao}`} alt={`Sala de ${sala.nome}, ao vivo`} loading="lazy" className="w-full h-full object-cover" />
        <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md bg-rose-600 text-[10px] font-bold text-white">AO VIVO</span>
        <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded-md bg-black/70 text-[10px] text-white flex items-center gap-1">
          <Eye className="w-3 h-3" aria-hidden />{milhar(sala.espectadores)}
        </span>
      </span>
      <span className="block text-[12px] font-bold text-zinc-100 truncate mt-1">{sala.nome}</span>
      <span className="block text-[10px] text-rose-300 truncate">Ao vivo agora</span>
    </a>
  );
};
