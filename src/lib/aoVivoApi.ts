import { supabase } from './supabase';
import { parceirosValidos, type Parceiro } from './aoVivo';

export async function carregarParceiros(): Promise<Parceiro[]> {
  const { data } = await supabase.from('app_settings').select('value').eq('key', 'public.ao_vivo').maybeSingle();
  return parceirosValidos(data?.value ?? null);
}

export function registrarClique(parceiro: string) {
  supabase.rpc('ao_vivo_registrar_clique', { p_parceiro: parceiro }).then(() => {}, () => {});
}
