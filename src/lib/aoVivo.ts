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
