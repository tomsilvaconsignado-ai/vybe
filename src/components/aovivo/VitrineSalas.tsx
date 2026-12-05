// Vitrine: salas online agora num site parceiro (Chaturbate, CAM4), com miniatura. A lista vem direto do
// site (lista pública para afiliados) e cada sala abre lá com o código de afiliado e a etiqueta "vybelog".
import React, { useEffect, useState } from 'react';
import { Eye, Loader2, RefreshCw } from 'lucide-react';
import { imagemDaSala, type Genero, type Sala } from '../../lib/aoVivo';
import type { Fonte } from '../../lib/fontesAoVivo';
import { registrarClique } from '../../lib/aoVivoApi';

const POR_PAGINA = 24;
const FILTROS: { id: Genero | null; rotulo: string }[] = [
  { id: null, rotulo: 'Todos' }, { id: 'f', rotulo: 'Mulheres' }, { id: 'c', rotulo: 'Casais' },
  { id: 'm', rotulo: 'Homens' }, { id: 't', rotulo: 'Trans' }
];
const milhar = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1).replace('.', ',')} mil` : String(n));

export const VitrineSalas: React.FC<{ fonte: Fonte }> = ({ fonte }) => {
  const [genero, setGenero] = useState<Genero | null>(null);
  const [regiao, setRegiao] = useState(true);
  const [pagina, setPagina] = useState(0);
  const [salas, setSalas] = useState<Sala[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState(false);
  const [fim, setFim] = useState(false);
  const [recarga, setRecarga] = useState(0);
  const [versao, setVersao] = useState(() => Math.floor(Date.now() / 60000));

  // miniaturas novas a cada minuto
  useEffect(() => {
    const t = window.setInterval(() => setVersao(Math.floor(Date.now() / 60000)), 60000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    let cancelado = false;
    setCarregando(true);
    setErro(false);
    fetch(fonte.endereco({ genero, regiao, pagina, porPagina: POR_PAGINA }))
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then(json => {
        if (cancelado) return;
        const novas = fonte.ler(json);
        setSalas(atual => {
          const base = pagina === 0 ? [] : atual;
          const vistos = new Set(base.map(s => s.usuario));
          return [...base, ...novas.filter(s => !vistos.has(s.usuario))];
        });
        setFim(novas.length < POR_PAGINA);
      })
      .catch(() => { if (!cancelado) setErro(true); })
      .finally(() => { if (!cancelado) setCarregando(false); });
    return () => { cancelado = true; };
  }, [fonte, genero, regiao, pagina, recarga]);

  const filtrar = (g: Genero | null, reg: boolean) => { setGenero(g); setRegiao(reg); setPagina(0); setSalas([]); setRecarga(n => n + 1); };
  const chip = (ativo: boolean) => `h-8 px-3 rounded-full text-[13px] font-semibold shrink-0 cursor-pointer transition-colors ${ativo ? 'bg-white text-black' : 'bg-white/[0.07] text-zinc-300 hover:bg-white/[0.12]'}`;

  return (
    <section aria-labelledby={`vitrine-${fonte.parceiro}`} className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id={`vitrine-${fonte.parceiro}`} className="text-base font-bold text-white flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-rose-500" aria-hidden />{fonte.titulo}
        </h2>
        <button type="button" onClick={() => filtrar(genero, regiao)} className="w-8 h-8 rounded-full text-zinc-400 hover:text-white hover:bg-white/[0.06] flex items-center justify-center cursor-pointer" aria-label="Atualizar a lista">
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>

      <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-4 px-4" role="group" aria-label="Filtros">
        <button type="button" onClick={() => filtrar(genero, !regiao)} className={chip(regiao)} aria-pressed={regiao}>{fonte.regiao}</button>
        {FILTROS.filter(f => f.id === null || fonte.generos.includes(f.id)).map(f => (
          <button key={f.rotulo} type="button" onClick={() => filtrar(f.id, regiao)} className={chip(genero === f.id)} aria-pressed={genero === f.id}>{f.rotulo}</button>
        ))}
      </div>

      {erro && salas.length === 0 && (
        <p className="py-8 text-center text-sm text-zinc-400">Não foi possível carregar as salas agora. Toque em atualizar para tentar de novo.</p>
      )}
      {!erro && !carregando && salas.length === 0 && (
        <p className="py-8 text-center text-sm text-zinc-400">Nenhuma sala com esse filtro agora.</p>
      )}

      <ul className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
        {salas.map(s => (
          <li key={s.parceiro + s.usuario}>
            <a href={s.link} target="_blank" rel="noopener noreferrer nofollow" onClick={() => registrarClique(s.parceiro)} className="group block rounded-2xl overflow-hidden bg-zinc-900 border border-white/[0.06]">
              <span className="relative block aspect-[4/3] bg-zinc-800">
                <img src={imagemDaSala(s, versao)} alt={`Sala de ${s.nome}`} loading="lazy" className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
                <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md bg-rose-600 text-[10px] font-bold text-white">AO VIVO</span>
                <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded-md bg-black/70 text-[11px] text-white flex items-center gap-1">
                  <Eye className="w-3 h-3" aria-hidden />{milhar(s.espectadores)}
                </span>
              </span>
              <span className="block px-2.5 py-2">
                <span className="block text-[13px] font-semibold text-white truncate">{s.nome}</span>
                {s.pais === 'BR' && <span className="block text-[11px] text-emerald-300">Brasil</span>}
              </span>
            </a>
          </li>
        ))}
      </ul>

      {carregando && <div className="py-6 flex justify-center"><Loader2 className="w-6 h-6 text-zinc-500 animate-spin" /></div>}
      {!carregando && !fim && salas.length > 0 && (
        <button type="button" onClick={() => setPagina(p => p + 1)} className="w-full py-2.5 rounded-xl text-sm font-semibold text-zinc-200 bg-white/[0.06] hover:bg-white/[0.1] cursor-pointer">
          Ver mais salas
        </button>
      )}
    </section>
  );
};
