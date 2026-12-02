// Comunidades perto de mim: reconhece a cidade ou o estado da pessoa no nome/descrição da comunidade.
// As comunidades não têm campo de local; o criador costuma pôr a cidade no nome ("Point de Encontro Aracaju SE").

const ESTADOS: Record<string, string> = {
  AC: 'acre', AL: 'alagoas', AP: 'amapa', AM: 'amazonas', BA: 'bahia', CE: 'ceara', DF: 'distrito federal',
  ES: 'espirito santo', GO: 'goias', MA: 'maranhao', MT: 'mato grosso', MS: 'mato grosso do sul', MG: 'minas gerais',
  PA: 'para', PB: 'paraiba', PR: 'parana', PE: 'pernambuco', PI: 'piaui', RJ: 'rio de janeiro', RN: 'rio grande do norte',
  RS: 'rio grande do sul', RO: 'rondonia', RR: 'roraima', SC: 'santa catarina', SP: 'sao paulo', SE: 'sergipe', TO: 'tocantins',
};
// nomes que também são palavras comuns: só a sigla vale
const SO_SIGLA = new Set(['PA']);

const sem = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const temPalavra = (texto: string, palavra: string) =>
  palavra !== '' && new RegExp(`(^|[^a-z0-9])${palavra.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z0-9])`).test(texto);

function siglaDe(estado: string): string | null {
  const e = estado.trim();
  if (/^[A-Za-z]{2}$/.test(e) && ESTADOS[e.toUpperCase()]) return e.toUpperCase();
  const n = sem(e);
  return Object.entries(ESTADOS).find(([, nome]) => nome === n)?.[0] ?? null;
}

export function pertoDeMim(texto: string, cidade: string, estado: string): 'cidade' | 'estado' | null {
  const t = sem(texto);
  if (cidade && temPalavra(t, sem(cidade))) return 'cidade';
  const uf = siglaDe(estado || '');
  if (!uf) return null;
  // sigla só em maiúsculas no texto original ("SE", não o "se" de "se você")
  if (new RegExp(`(^|[^A-Za-z])${uf}($|[^A-Za-z])`).test(texto)) return 'estado';
  if (!SO_SIGLA.has(uf) && temPalavra(t, ESTADOS[uf]!)) return 'estado';
  return null;
}

/** Cidade primeiro, depois estado, depois o resto (cada grupo na ordem original) */
export function ordenarPorRegiao<T extends { name: string; description: string }>(lista: T[], cidade: string, estado: string) {
  const peso = { cidade: 0, estado: 1 } as const;
  return lista
    .map((c, i) => ({ ...c, perto: pertoDeMim(`${c.name} ${c.description}`, cidade, estado), i }))
    .sort((a, b) => (a.perto ? peso[a.perto] : 2) - (b.perto ? peso[b.perto] : 2) || a.i - b.i)
    .map(({ i: _i, ...c }) => c);
}
