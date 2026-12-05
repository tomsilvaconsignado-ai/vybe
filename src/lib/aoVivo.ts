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
export interface Sala { usuario: string; nome: string; genero: string; espectadores: number; pais: string; imagem: string; link: string }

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
