// O Supabase responde 402 quando o projeto é bloqueado (ex.: limite de tráfego do plano).
// Aqui o app percebe isso e troca o erro genérico por um aviso claro.
let restrito = false;
const ouvintes = new Set<() => void>();

export const servicoRestrito = () => restrito;

export function assinarRestricao(aoMudar: () => void) {
  ouvintes.add(aoMudar);
  return () => { ouvintes.delete(aoMudar); };
}

export function marcarServicoRestrito() {
  if (restrito) return;
  restrito = true;
  ouvintes.forEach((f) => f());
}

type Buscar = (entrada: RequestInfo | URL, opcoes?: RequestInit) => Promise<Response>;

export function criarFetchVigiado(base: Buscar = (e, o) => fetch(e, o), aoRestringir: () => void = marcarServicoRestrito): Buscar {
  return async (entrada, opcoes) => {
    const resposta = await base(entrada, opcoes);
    if (resposta.status === 402) aoRestringir();
    return resposta;
  };
}
