// Ao vivo: sites parceiros de live cam. A lista vem de app_settings 'public.ao_vivo' (texto JSON).

export interface Parceiro { id: string; nome: string; descricao: string; url: string }

/** Só itens completos e com endereço https entram (a lista é editada direto no banco) */
export function parceirosValidos(bruto: unknown): Parceiro[] {
  let lista: unknown;
  try { lista = typeof bruto === 'string' ? JSON.parse(bruto) : bruto; } catch { return []; }
  if (!Array.isArray(lista)) return [];
  return lista
    .filter((p): p is Record<string, unknown> => !!p && typeof p === 'object')
    .filter(p => typeof p.id === 'string' && p.id && typeof p.nome === 'string' && typeof p.url === 'string' && /^https:\/\//i.test(p.url))
    .map(p => ({ id: p.id as string, nome: p.nome as string, descricao: typeof p.descricao === 'string' ? p.descricao : '', url: p.url as string }));
}

// ---------- Vitrine de salas online do Chaturbate (lista pública para afiliados) ----------

export type Genero = 'f' | 'c' | 'm' | 't';
export type FonteDeSalas = 'chaturbate' | 'cam4';
export interface Sala { parceiro: FonteDeSalas; usuario: string; nome: string; genero: string; espectadores: number; pais: string; imagem: string; link: string }

/** Código de afiliado (campaign) do link salvo na lista de parceiros */
export function campanhaDoLink(url: string): string | null {
  try {
    const c = new URL(url).searchParams.get('campaign');
    return c && /^[A-Za-z0-9]{2,20}$/.test(c) ? c : null;
  } catch { return null; }
}

const seguro = (u: unknown, hosts: RegExp) => {
  if (typeof u !== 'string') return null;
  try { const x = new URL(u); return x.protocol === 'https:' && hosts.test(x.hostname) ? x : null; } catch { return null; }
};

export function salasValidas(json: unknown): Sala[] {
  const lista = (json && typeof json === 'object' && Array.isArray((json as { results?: unknown }).results))
    ? (json as { results: Record<string, unknown>[] }).results : [];
  const salas: Sala[] = [];
  for (const r of lista) {
    const imagem = seguro(r.image_url, /(^|\.)mmcdn\.com$/);
    const link = seguro(r.chat_room_url_revshare, /(^|\.)chaturbate\.com$/);
    if (!imagem || !link || typeof r.username !== 'string') continue;
    link.searchParams.set('track', 'vybelog');
    salas.push({
      parceiro: 'chaturbate',
      usuario: r.username,
      nome: typeof r.display_name === 'string' && r.display_name ? r.display_name : r.username,
      genero: typeof r.gender === 'string' ? r.gender : '',
      espectadores: typeof r.num_users === 'number' ? r.num_users : 0,
      pais: typeof r.country === 'string' ? r.country : '',
      imagem: imagem.toString(),
      link: link.toString()
    });
  }
  return salas;
}

export function enderecoDasSalas(campanha: string, f: { genero: Genero | null; sulAmerica: boolean; pagina: number; porPagina: number }): string {
  const u = new URL('https://chaturbate.com/api/public/affiliates/onlinerooms/');
  u.searchParams.set('wm', campanha);
  u.searchParams.set('client_ip', 'request_ip');
  u.searchParams.set('format', 'json');
  u.searchParams.set('limit', String(f.porPagina));
  u.searchParams.set('offset', String(f.pagina * f.porPagina));
  if (f.genero) u.searchParams.set('gender', f.genero);
  if (f.sulAmerica) u.searchParams.set('region', 'southamerica');
  return u.toString();
}

// ---------- Vitrine de salas online do CAM4 (feed público do CAM4Pays) ----------

/** Número de afiliado (aff_id) do link do CAM4 salvo na lista de parceiros */
export function afiliadoDoLink(url: string): string | null {
  try {
    const a = new URL(url).searchParams.get('aff_id');
    return a && /^[0-9]{1,10}$/.test(a) ? a : null;
  } catch { return null; }
}

const GENERO_CAM4: Record<string, Genero> = { female: 'f', male: 'm', shemale: 't' };
const GENERO_PARA_CAM4: Partial<Record<Genero, string>> = { f: 'female', m: 'male', t: 'shemale' };

export function salasCam4(json: unknown): Sala[] {
  const lista = Array.isArray(json) ? (json as Record<string, unknown>[]) : [];
  const salas: Sala[] = [];
  for (const r of lista) {
    if (!r || typeof r !== 'object' || typeof r.nickname !== 'string') continue;
    // a miniatura é um endereço assinado: vai como veio
    const imagem = seguro(r.thumb, /(^|\.)xcdnpro\.com$/);
    const link = seguro(r.link, /^offers\.cam4tracking\.com$/);
    if (!imagem || !link) continue;
    link.searchParams.set('aff_sub', 'vybelog');
    salas.push({
      parceiro: 'cam4',
      usuario: r.nickname,
      nome: r.nickname,
      genero: typeof r.gender === 'string' ? (GENERO_CAM4[r.gender] ?? r.gender) : '',
      espectadores: typeof r.viewers === 'number' ? r.viewers : 0,
      pais: typeof r.country === 'string' ? r.country.toUpperCase() : '',
      imagem: r.thumb as string,
      link: link.toString()
    });
  }
  return salas;
}

export function enderecoCam4(afiliado: string, f: { genero: Genero | null; brasil: boolean; pagina: number; porPagina: number }): string {
  const u = new URL('https://api.cam4pays.com/api/v1/cams/online.json');
  u.searchParams.set('aff_id', afiliado);
  u.searchParams.set('prog', 'rs');
  u.searchParams.set('order_by', 'viewers_desc');
  u.searchParams.set('limit', String(f.porPagina));
  u.searchParams.set('page', String(f.pagina + 1));
  const g = f.genero ? GENERO_PARA_CAM4[f.genero] : undefined;
  if (g) u.searchParams.set('gender', g);
  if (f.brasil) u.searchParams.set('country', 'br');
  return u.toString();
}

/** Miniatura a mostrar: a do Chaturbate ganha versão por minuto para não ficar velha no cache */
export function imagemDaSala(sala: Sala, versao: number): string {
  return sala.parceiro === 'chaturbate' ? `${sala.imagem}?v=${versao}` : sala.imagem;
}

/** Junta duas listas alternando os itens */
export function intercalar<A, B>(a: A[], b: B[]): (A | B)[] {
  const r: (A | B)[] = [];
  for (let i = 0; i < Math.max(a.length, b.length); i++) { if (i < a.length) r.push(a[i]); if (i < b.length) r.push(b[i]); }
  return r;
}

/** Reparte até `max` salas entre `faixas` faixas, uma para cada por vez */
export function distribuirSalas<T>(itens: T[], faixas: number, max: number): T[][] {
  const grupos: T[][] = Array.from({ length: faixas }, () => []);
  itens.slice(0, max).forEach((item, i) => grupos[i % faixas].push(item));
  return grupos;
}

/** Onde cada sala entra na faixa (índice do perfil antes do qual ela aparece; n = depois do último) */
export function posicoesAoVivo(perfis: number, quantas: number): number[] {
  return [1, 4].slice(0, quantas).map(p => Math.min(p, perfis));
}

/** Número da faixa "Ao vivo" que entra depois do item i de uma lista (-1 = nenhuma) */
export function faixaAoVivoEm(i: number, primeiro: number, cada: number): number {
  return i >= primeiro && (i - primeiro) % cada === 0 ? (i - primeiro) / cada : -1;
}

/** n itens a partir de `inicio`, voltando ao começo da lista (sem repetir dentro do trecho) */
export function trechoCircular<T>(lista: T[], inicio: number, n: number): T[] {
  if (lista.length === 0) return [];
  return Array.from({ length: Math.min(n, lista.length) }, (_, k) => lista[(inicio + k) % lista.length]);
}
