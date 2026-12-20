// Primeiras duas semanas: gente ativa do mesmo estado, quem a pessoa procura primeiro.
// Achar alguém perto logo no começo é o que mais faz a pessoa voltar.
import React, { useEffect, useState } from 'react';
import { MapPin } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { fetchSameRegionProfiles } from '../../lib/geo';
import { fetchProfilesByIds } from '../../lib/social';
import type { UserProfile } from '../../types';

const DIAS = 14;

// mesma regra de public.is_interested_in
const procura = (busca: string[], tipo: UserProfile['profileType']) =>
  busca.includes('all') || tipo === 'polyamorous' ||
  ((tipo === 'couple' || tipo === 'joint_profile') && busca.includes('couples')) ||
  (tipo === 'single_female' && busca.includes('singles_female')) ||
  (tipo === 'single_male' && busca.includes('singles_male')) ||
  ((tipo as string) === 'single_other' && busca.includes('singles_other'));

export const novoNoVybelog = (criadoEm?: string) =>
  !!criadoEm && Date.now() - new Date(criadoEm).getTime() < DIAS * 86400000;

export const PertoDeVoce: React.FC<{ className?: string }> = ({ className = '' }) => {
  const { currentUser, following, toggleFollow, setSelectedProfileId } = useApp();
  const [perfis, setPerfis] = useState<UserProfile[]>([]);
  const novo = novoNoVybelog(currentUser.criadoEm);

  useEffect(() => {
    if (!novo || !currentUser.id) return;
    let ativo = true;
    (async () => {
      const ids = (await fetchSameRegionProfiles('state')).map(r => r.id).filter(id => id !== currentUser.id).slice(0, 30);
      const lista = await fetchProfilesByIds(ids);
      if (!ativo) return;
      const ordem = new Map(ids.map((id, i) => [id, i]));
      const busca = currentUser.compatibilityPrefs?.interestedIn ?? [];
      const nota = (p: UserProfile) => (busca.length === 0 || procura(busca, p.profileType) ? 0 : 1000) + (ordem.get(p.id) ?? 999);
      setPerfis(lista.sort((a, b) => nota(a) - nota(b)).slice(0, 10));
    })();
    return () => { ativo = false; };
  }, [novo, currentUser.id]);

  const visiveis = perfis.filter(p => !following.includes(p.id));
  if (!novo || visiveis.length === 0) return null;

  return (
    <section className={className}>
      <h3 className="text-xs font-bold text-zinc-300 uppercase tracking-wider mb-2 flex items-center gap-1.5">
        <MapPin className="w-3.5 h-3.5 text-orange-300" />Perto de você
      </h3>
      <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1">
        {visiveis.map(p => (
          <div key={p.id} className="shrink-0 w-28">
            <button type="button" onClick={() => setSelectedProfileId(p.id)} className="block w-28 text-left cursor-pointer group">
              <div className="w-28 h-36 rounded-2xl overflow-hidden bg-zinc-900 border border-purple-900/30 group-hover:border-purple-500/60 transition-colors">
                <img src={p.avatarUrl} alt="" loading="lazy" className="w-full h-full object-cover" />
              </div>
              <p className="text-[12px] font-bold text-zinc-100 truncate mt-1">{p.displayName}{p.isVerified && <span className="text-purple-400 ml-0.5">✓</span>}</p>
              <p className="text-[11px] text-zinc-500 truncate">{p.city}</p>
            </button>
            <button
              type="button"
              onClick={() => toggleFollow(p.id)}
              className="mt-1.5 w-full h-8 rounded-lg text-[12px] font-semibold fundo-neon text-white cursor-pointer"
            >
              Seguir
            </button>
          </div>
        ))}
      </div>
    </section>
  );
};
