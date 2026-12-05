// Cartão de sala ao vivo do tamanho dos cartões de perfil (faixas do Descobrir). Abre no site parceiro.
import React, { useEffect, useState } from 'react';
import { Eye } from 'lucide-react';
import { carregarParceiros, registrarClique } from '../../lib/aoVivoApi';
import { imagemDaSala, intercalar, type Sala } from '../../lib/aoVivo';
import { fontesDosParceiros } from '../../lib/fontesAoVivo';

const milhar = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1).replace('.', ',')} mil` : String(n));

/** Até `max` salas populares da região agora, alternando os sites parceiros (vazio se nenhum responder) */
export function useSalasAoVivo(max: number): Sala[] {
  const [salas, setSalas] = useState<Sala[]>([]);
  useEffect(() => {
    let ativo = true;
    (async () => {
      const fontes = fontesDosParceiros(await carregarParceiros());
      const listas = await Promise.all(fontes.map(f =>
        fetch(f.endereco({ genero: null, regiao: true, pagina: 0, porPagina: max * 2 }))
          .then(r => (r.ok ? r.json() : null)).then(j => (j ? f.ler(j) : []), () => [] as Sala[])
      ));
      const juntas = listas.reduce<Sala[]>((acc, l) => intercalar(acc, l), []);
      if (ativo) setSalas(juntas.slice(0, max));
    })().catch(() => {});
    return () => { ativo = false; };
  }, [max]);
  return salas;
}

export const CartaoAoVivo: React.FC<{ sala: Sala }> = ({ sala }) => {
  const [versao] = useState(() => Math.floor(Date.now() / 60000));
  return (
    <a href={sala.link} target="_blank" rel="noopener noreferrer nofollow" onClick={() => registrarClique(sala.parceiro)} className="shrink-0 w-28 text-left group block">
      <span className="relative block w-28 h-36 rounded-2xl overflow-hidden bg-zinc-900 border border-rose-700/50 group-hover:border-rose-500 transition-colors">
        <img src={imagemDaSala(sala, versao)} alt={`Sala de ${sala.nome}, ao vivo`} loading="lazy" className="w-full h-full object-cover" />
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
