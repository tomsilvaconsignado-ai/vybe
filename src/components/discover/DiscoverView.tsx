import React, { useEffect, useState } from 'react';
import { m } from 'motion/react';
import { fetchNearbyProfiles, fetchSameRegionProfiles } from '../../lib/geo';
import { notify } from '../common/Feedback';
import { useApp } from '../../context/AppContext';
import { ProfileCard } from './ProfileCard';
import { FaixaAoVivo } from '../aovivo/FaixaAoVivo';
import { useSalasAoVivo } from '../aovivo/CartaoAoVivo';
import { faixaAoVivoEm, trechoCircular } from '../../lib/aoVivo';
import { 
  Search, 
  SlidersHorizontal, 
  LayoutGrid, 
  List, 
  Sparkles, 
  ShieldCheck, 
  MapPin, 
  Users, 
  Flame,
  CheckCircle2,
  X
} from 'lucide-react';
import { ProfileType } from '../../types';
import { calculateCompatibility } from '../../utils/compatibility';
import { useEstadoSalvo } from '../../lib/estadoSalvo';
import { Seletor } from '../common/Seletor';
import type { UserProfile } from '../../types';
import { DestaquesDescobrir } from '../growth/DestaquesDescobrir';
import { ConviteCard } from '../growth/ConviteCard';

interface DiscoverViewProps {
  initialFilter?: 'all' | 'couples' | 'singles';
}

// Preferências da busca por distância ficam no aparelho (conveniência; nada sensível)
const NEARBY_KEY = 'vybelog:nearby-only';
const RADIUS_KEY = 'vybelog:nearby-radius';
const MODE_KEY = 'vybelog:nearby-mode';
const RADIUS_OPTIONS = [5, 10, 25, 50, 100, 300];
type AreaMode = 'radius' | 'city' | 'state';
interface AreaMatch { km?: number; match?: 'city' | 'state' }
const readStored = (key: string) => {
  try { return localStorage.getItem(key); } catch { return null; }
};
const store = (key: string, value: string) => {
  try { localStorage.setItem(key, value); } catch { /* armazenamento indisponível */ }
};

export const DiscoverView: React.FC<DiscoverViewProps> = ({ initialFilter = 'all' }) => {
  const {
    profiles, currentUser, getCompatibility, discoverSearch: searchQuery, setDiscoverSearch: setSearchQuery,
    hasLocation, enableLocation, ensureProfiles, isAuthorizedAdmin } = useApp();
  const [selectedType, setSelectedType] = useEstadoSalvo<string>(`descobrir.${initialFilter}.tipo`,
    initialFilter === 'couples' ? 'couple' : initialFilter === 'singles' ? 'singles' : 'all'
  );
  const [onlyVerified, setOnlyVerified] = useEstadoSalvo<boolean>(`descobrir.${initialFilter}.verificados`, false);
  const [nearbyOnly, setNearbyOnly] = useState<boolean>(() => readStored(NEARBY_KEY) === '1');
  const [radiusKm, setRadiusKm] = useState<number>(() => {
    const saved = Number(readStored(RADIUS_KEY));
    return RADIUS_OPTIONS.includes(saved) ? saved : 25;
  });
  const [sortBy, setSortBy] = useEstadoSalvo<'compatibility' | 'distance' | 'recent'>(`descobrir.${initialFilter}.ordem`, () => (readStored(NEARBY_KEY) === '1' ? 'distance' : 'compatibility'));
  const [viewMode, setViewMode] = useEstadoSalvo<'grid' | 'list'>('descobrir.visualizacao', 'grid');
  const [showFiltersModal, setShowFiltersModal] = useState(false);

  // Como "perto" é decidido: raio pelo GPS (mais a mesma cidade do cadastro), só a cidade ou só o estado
  const [areaMode, setAreaMode] = useState<AreaMode>(() => {
    const saved = readStored(MODE_KEY);
    return saved === 'city' || saved === 'state' ? saved : 'radius';
  });
  const sharesCity = currentUser.locationPrivacy === 'city';
  // Sem GPS o raio não funciona; sem mostrar a própria cidade, a busca por cidade também não
  const effectiveMode: AreaMode =
    areaMode === 'radius' && !hasLocation ? (sharesCity ? 'city' : 'state')
    : areaMode === 'city' && !sharesCity ? 'state'
    : areaMode;

  // Resultado vem do banco (inclusive quem não estava entre os perfis carregados)
  const [nearby, setNearby] = useState<Map<string, AreaMatch> | null>(null);
  const [nearbyLoading, setNearbyLoading] = useState(false);
  const [locating, setLocating] = useState(false);
  const nearbyActive = nearbyOnly && currentUser.locationPrivacy !== 'hidden' && hasLocation !== null;

  useEffect(() => {
    if (!nearbyActive) {
      setNearby(null);
      return;
    }
    let cancelled = false;
    setNearbyLoading(true);
    (async () => {
      const found = new Map<string, AreaMatch>();
      if (effectiveMode === 'radius') {
        // Raio em km + quem cadastrou a mesma cidade (cobre quem ainda não ativou o GPS)
        const [byGps, byCity] = await Promise.all([
          fetchNearbyProfiles(radiusKm),
          sharesCity ? fetchSameRegionProfiles('city') : Promise.resolve([])
        ]);
        byCity.forEach(r => found.set(r.id, { match: 'city' }));
        byGps.forEach(r => found.set(r.id, { ...found.get(r.id), km: r.km }));
      } else {
        (await fetchSameRegionProfiles(effectiveMode)).forEach(r => found.set(r.id, { match: r.match }));
      }
      if (cancelled) return;
      setNearby(found);
      await ensureProfiles([...found.keys()]);
      if (!cancelled) setNearbyLoading(false);
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nearbyActive, radiusKm, effectiveMode]);

  const chooseMode = (mode: AreaMode) => {
    setAreaMode(mode);
    store(MODE_KEY, mode);
  };

  const toggleNearby = (on: boolean) => {
    setNearbyOnly(on);
    store(NEARBY_KEY, on ? '1' : '0');
    setSortBy(on ? 'distance' : 'compatibility');
  };
  const chooseRadius = (km: number) => {
    setRadiusKm(km);
    store(RADIUS_KEY, String(km));
    chooseMode('radius');
  };
  const handleEnableLocation = async () => {
    setLocating(true);
    const error = await enableLocation();
    setLocating(false);
    if (error) {
      notify(error, 'error');
      return;
    }
    toggleNearby(true);
    chooseMode('radius');
  };

  // Distância de cada perfil: a da busca por raio ou a calculada para os perfis carregados
  const distanceOf = (prof: { id: string; approximateDistanceKm?: number }) => nearby?.get(prof.id)?.km ?? prof.approximateDistanceKm;
  // Sem distância, quem é da mesma cidade vem antes de quem é só do mesmo estado
  const proximityRank = (prof: { id: string; approximateDistanceKm?: number }) => {
    const km = distanceOf(prof);
    if (km !== undefined) return km;
    const match = nearby?.get(prof.id)?.match;
    return match === 'city' ? 100_000 : match === 'state' ? 200_000 : Infinity;
  };

  // Filter pipeline
  const filteredProfiles = profiles.filter(prof => {
    // Search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const match = 
        prof.displayName.toLowerCase().includes(q) ||
        prof.username.toLowerCase().includes(q) ||
        prof.city.toLowerCase().includes(q) ||
        prof.state.toLowerCase().includes(q) ||
        prof.interests.some(i => i.toLowerCase().includes(q));
      if (!match) return false;
    }

    // Type filter
    if (selectedType === 'couple' && prof.profileType !== 'couple') return false;
    if (selectedType === 'singles' && !['single_female', 'single_male', 'single_other'].includes(prof.profileType)) return false;
    if (selectedType === 'single_other' && prof.profileType !== 'single_other') return false;
    if (selectedType === 'single_female' && prof.profileType !== 'single_female') return false;
    if (selectedType === 'single_male' && prof.profileType !== 'single_male') return false;
    if (selectedType === 'polyamorous' && prof.profileType !== 'polyamorous') return false;

    // Verified only
    if (onlyVerified && !prof.isVerified) return false;

    // Só perto de mim: apenas quem o banco encontrou dentro do raio
    if (nearbyActive && nearby && !nearby.has(prof.id)) return false;

    return true;
  });

  // salas ao vivo no meio das pessoas: depois do 6º perfil e a cada 12 (as 6 primeiras salas ficam nos destaques)
  const salasAoVivo = useSalasAoVivo(40);
  const faixaNaLista = (i: number) => {
    const k = faixaAoVivoEm(i, 5, 12);
    return k < 0 ? null : <FaixaAoVivo salas={trechoCircular(salasAoVivo, 6 + k * 8, 8)} className="sm:col-span-2 lg:col-span-3" />;
  };

  // Sorting
  const destaque =(p: UserProfile) => (p.growth?.featured || p.growth?.vip ? 1 : 0);
  const sortedProfiles = [...filteredProfiles].sort((a, b) => {
    // perfis em destaque (recompensa) ou VIP aparecem primeiro, sem alterar a ordem entre os demais
    if (destaque(a) !== destaque(b)) return destaque(b) - destaque(a);
    if (sortBy === 'compatibility') {
      const compatA = getCompatibility(a).score;
      const compatB = getCompatibility(b).score;
      return compatB - compatA;
    }
    if (sortBy === 'distance') {
      // Quem não tem distância conhecida vai para o fim
      return proximityRank(a) - proximityRank(b);
    }
    return 0; // default recent
  });

  return (
    <div className="max-w-6xl mx-auto pt-3 pb-6 px-4">
      
      {/* Filtros logo abaixo do cabeçalho (sem título); a contagem de perfis é só para a administração */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h1 className="text-[22px] sm:text-2xl font-extrabold tracking-tight text-white">Descobrir</h1>
        {isAuthorizedAdmin ? (
          <span className="text-[12px] font-semibold px-2.5 py-1 rounded-full bg-amber-950/60 text-amber-300 border border-amber-800/40" title="Visível só para a administração">
            {sortedProfiles.length} perfis disponíveis (admin)
          </span>
        ) : null}

        {/* View mode toggle & Filter button */}
        <div className="flex items-center gap-2">
          <div className="bg-white/[0.06] p-1 rounded-xl flex items-center gap-1">
            <button
              onClick={() => setViewMode('grid')}
              className={`relative p-1.5 rounded-lg transition-colors cursor-pointer ${
                viewMode === 'grid' ? 'text-zinc-950' : 'text-zinc-400 hover:text-zinc-200'
              }`}
              title="Ver em grade" aria-label="Ver em grade"
            >
              {viewMode === 'grid' && <m.span layoutId="descobrir-modo" transition={{ type: 'spring', stiffness: 500, damping: 38 }} className="absolute inset-0 rounded-lg bg-white" aria-hidden />}
              <LayoutGrid className="relative w-4 h-4" />
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={`relative p-1.5 rounded-lg transition-colors cursor-pointer ${
                viewMode === 'list' ? 'text-zinc-950' : 'text-zinc-400 hover:text-zinc-200'
              }`}
              title="Ver em lista" aria-label="Ver em lista"
            >
              {viewMode === 'list' && <m.span layoutId="descobrir-modo" transition={{ type: 'spring', stiffness: 500, damping: 38 }} className="absolute inset-0 rounded-lg bg-white" aria-hidden />}
              <List className="relative w-4 h-4" />
            </button>
          </div>

          <button
            onClick={() => setShowFiltersModal(!showFiltersModal)}
            className={`h-9 px-3.5 rounded-xl text-[13px] font-semibold border flex items-center gap-1.5 transition-all cursor-pointer ${
              showFiltersModal
                ? 'bg-white text-zinc-950 border-white'
                : 'bg-white/[0.06] border-transparent text-zinc-200 hover:text-white hover:bg-white/[0.1]'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span>Filtros</span>
          </button>
        </div>
      </div>

      {/* Quick Search & Pill Filters */}
      <div className="mb-4 space-y-3">
        <div className="relative w-full">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
          <input
            type="text"
            placeholder="Buscar por nome, cidade ou interesse (vinho, praia...)"
            aria-label="Buscar perfis"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 h-10 bg-white/[0.06] border border-transparent rounded-xl text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-purple-500/60"
          />
        </div>

        {/* Profile Type Badges */}
        <div className="flex items-center gap-1.5 overflow-x-auto w-full no-scrollbar">
          {[
            { id: 'all', label: 'Todos' },
            { id: 'couple', label: 'Casais' },
            { id: 'singles', label: 'Solteiros(as)' },
            { id: 'single_female', label: 'Mulheres' },
            { id: 'single_male', label: 'Homens' },
            { id: 'single_other', label: 'Não binários e outros' },
            { id: 'polyamorous', label: 'Poliamor' },
          ].map(type => (
            <button
              key={type.id}
              onClick={() => setSelectedType(type.id)}
              className={`h-8 px-3.5 rounded-full text-[13px] font-semibold shrink-0 transition-all cursor-pointer ${
                selectedType === type.id
                  ? 'bg-white text-zinc-950'
                  : 'bg-white/[0.07] text-zinc-300 hover:text-white hover:bg-white/[0.11]'
              }`}
            >
              {type.label}
            </button>
          ))}
        </div>
      </div>

      {/* Perto de mim: busca por distância real */}
      <div className="border border-white/[0.07] rounded-2xl p-3.5 mb-5">
        {currentUser.locationPrivacy === 'hidden' ? (
          <p className="text-xs text-zinc-400 flex items-center gap-2">
            <MapPin className="w-4 h-4 text-zinc-500 shrink-0" />
            Sua localização está oculta. Para ver quem está perto, escolha "Cidade" ou "Região aproximada" em Configurações.
          </p>
        ) : hasLocation === null ? null : (
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
              <label className="flex items-center gap-2.5 cursor-pointer shrink-0">
                <button
                  type="button"
                  role="switch"
                  aria-checked={nearbyOnly}
                  onClick={() => toggleNearby(!nearbyOnly)}
                  className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer ${nearbyOnly ? 'bg-emerald-600' : 'bg-zinc-700'}`}
                >
                  <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all ${nearbyOnly ? 'left-[22px]' : 'left-0.5'}`} />
                </button>
                <span className="text-xs font-bold text-white flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-rose-400" /> Só perto de mim
                </span>
              </label>
              {!hasLocation && (
                <button
                  type="button"
                  onClick={handleEnableLocation}
                  disabled={locating}
                  className="text-xs font-semibold text-fuchsia-300 hover:text-fuchsia-200 text-left disabled:opacity-50 cursor-pointer"
                >
                  {locating ? 'Localizando...' : 'Ativar GPS para buscar por km →'}
                </button>
              )}
            </div>

            {nearbyOnly && (
              <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-0.5">
                {hasLocation && RADIUS_OPTIONS.map(km => (
                  <button
                    key={km}
                    type="button"
                    onClick={() => chooseRadius(km)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold shrink-0 cursor-pointer ${
                      effectiveMode === 'radius' && radiusKm === km ? 'bg-white text-zinc-950' : 'bg-white/[0.07] text-zinc-300 hover:text-white hover:bg-white/[0.11]'
                    }`}
                  >
                    {km} km
                  </button>
                ))}
                {sharesCity && currentUser.city && (
                  <button
                    type="button"
                    onClick={() => chooseMode('city')}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold shrink-0 cursor-pointer ${
                      effectiveMode === 'city' ? 'bg-white text-zinc-950' : 'bg-white/[0.07] text-zinc-300 hover:text-white hover:bg-white/[0.11]'
                    }`}
                  >
                    Minha cidade · {currentUser.city}
                  </button>
                )}
                {currentUser.state && (
                  <button
                    type="button"
                    onClick={() => chooseMode('state')}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold shrink-0 cursor-pointer ${
                      effectiveMode === 'state' ? 'bg-white text-zinc-950' : 'bg-white/[0.07] text-zinc-300 hover:text-white hover:bg-white/[0.11]'
                    }`}
                  >
                    Meu estado · {currentUser.state}
                  </button>
                )}
                {nearbyLoading && <span className="text-[12px] text-zinc-500 shrink-0">buscando...</span>}
              </div>
            )}
            {nearbyOnly && effectiveMode === 'radius' && sharesCity && (
              <p className="text-[12px] text-zinc-500">Inclui também quem cadastrou {currentUser.city || 'a sua cidade'}, mesmo sem GPS.</p>
            )}
            {nearbyOnly && !sharesCity && (
              <p className="text-[12px] text-zinc-500">Para buscar pela cidade, escolha "Mostrar Cidade" em Configurações.</p>
            )}
          </div>
        )}
      </div>

      {/* Advanced Filters Expandable Drawer */}
      {showFiltersModal && (
        <div className="bg-white/[0.04] border border-white/[0.08] rounded-3xl p-5 mb-6 shadow-2xl animate-in fade-in space-y-4">
          <div className="flex items-center justify-between border-b border-purple-900/30 pb-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-fuchsia-400" />
              Critérios de Compatibilidade & Filtros de Busca
            </h3>
            <button
              onClick={() => setShowFiltersModal(false)}
              className="text-zinc-400 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            {/* Sort by */}
            <div>
              <label className="block text-xs font-semibold text-zinc-300 mb-1.5">Ordenar por:</label>
              <Seletor
                value={sortBy}
                onChange={e => setSortBy(e.target.value as any)}
                className="w-full p-2 bg-zinc-900 border border-purple-900/40 rounded-xl text-xs text-zinc-200 focus:outline-none"
              >
                <option value="compatibility">Maior sintonia</option>
                <option value="distance">Menor Distância Geográfica</option>
                <option value="recent">Atividade Mais Recente</option>
              </Seletor>
            </div>

            {/* Verified only checkbox */}
            <div className="flex items-center pt-5">
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyVerified}
                  onChange={e => setOnlyVerified(e.target.checked)}
                  className="accent-purple-500 rounded cursor-pointer"
                />
                <span className="text-xs font-semibold text-zinc-200 flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                  Apenas Perfis Verificados (+18)
                </span>
              </label>
            </div>
          </div>
        </div>
      )}

      {initialFilter === 'all' && <DestaquesDescobrir />}
      {initialFilter === 'couples' && <div className="mb-6"><ConviteCard variante="casal" /></div>}

      {/* Profiles Output */}
      {sortedProfiles.length > 0 ? (
        <div className={
          viewMode === 'grid'
            ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6'
            : 'space-y-4'
        }>
          {sortedProfiles.map((profile, i) => (
            <React.Fragment key={profile.id}>
              <ProfileCard profile={profile} viewMode={viewMode} regionMatch={nearby?.get(profile.id)?.match} />
              {faixaNaLista(i)}
            </React.Fragment>
          ))}
        </div>
      ) : (
        <div className="p-12 text-center bg-white/[0.03] border border-white/[0.07] rounded-3xl">
          <Users className="w-12 h-12 text-purple-400 mx-auto mb-3 opacity-60" />
          {nearbyActive && nearbyLoading ? (
            <p className="text-xs text-zinc-400">Procurando pessoas perto de você...</p>
          ) : (
            <>
              <h3 className="text-base font-bold text-white mb-1">
                {!nearbyActive ? 'Nenhum perfil corresponde aos filtros'
                  : effectiveMode === 'radius' ? `Ninguém em até ${radiusKm} km com esses filtros`
                  : effectiveMode === 'city' ? `Ninguém de ${currentUser.city} com esses filtros`
                  : `Ninguém de ${currentUser.state} com esses filtros`}
              </h3>
              <p className="text-xs text-zinc-400 max-w-sm mx-auto mb-4">
                {nearbyActive
                  ? 'Amplie a área ou desligue "Só perto de mim" para ver pessoas de outras regiões.'
                  : 'Tente desmarcar alguns filtros para descobrir mais pessoas.'}
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                {nearbyActive && effectiveMode === 'city' && (
                  <button
                    onClick={() => chooseMode('state')}
                    className="px-4 py-2 rounded-xl bg-gradient-to-r from-fuchsia-600 via-pink-600 to-orange-600 text-white text-xs font-semibold cursor-pointer"
                  >
                    Ver todo o estado ({currentUser.state})
                  </button>
                )}
                {nearbyActive && effectiveMode === 'radius' && radiusKm < RADIUS_OPTIONS[RADIUS_OPTIONS.length - 1] && (
                  <button
                    onClick={() => chooseRadius(RADIUS_OPTIONS.find(km => km > radiusKm) ?? radiusKm)}
                    className="px-4 py-2 rounded-xl bg-gradient-to-r from-fuchsia-600 via-pink-600 to-orange-600 text-white text-xs font-semibold cursor-pointer"
                  >
                    Aumentar para {RADIUS_OPTIONS.find(km => km > radiusKm)} km
                  </button>
                )}
                <button
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedType('all');
                    setOnlyVerified(false);
                  }}
                  className="px-4 py-2 rounded-xl bg-purple-950 text-purple-300 border border-purple-800/40 text-xs font-semibold hover:bg-purple-900/50 cursor-pointer"
                >
                  Redefinir Filtros
                </button>
              </div>
            </>
          )}
        </div>
      )}

    </div>
  );
};
