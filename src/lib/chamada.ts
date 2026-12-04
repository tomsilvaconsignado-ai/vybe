// Videochamada: regras puras (sem rede), para testar.

export type FimDaChamada = 'recusada' | 'perdida' | 'encerrada' | 'cancelada' | 'falhou';

/** Quanto tempo a chamada toca antes de desistir (o banco aceita atender até 60 s) */
export const TOQUE_MS = 45_000;

export function duracaoDaChamada(segundos: number): string {
  const s = Math.max(0, Math.floor(segundos));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  const dois = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${dois(m)}:${dois(r)}` : `${m}:${dois(r)}`;
}

export function tocouDemais(criadaEm: string, agora = new Date()): boolean {
  return agora.getTime() - new Date(criadaEm).getTime() > TOQUE_MS;
}

interface Ambiente { VITE_TURN_URL?: string; VITE_TURN_USER?: string; VITE_TURN_PASS?: string }

/**
 * STUN gratuito descobre o caminho direto entre os dois aparelhos. Em algumas redes de celular esse
 * caminho é bloqueado e só um servidor TURN (retransmissor) resolve; ele entra aqui quando configurado.
 */
export function servidoresIce(env: Ambiente): RTCIceServer[] {
  const lista: RTCIceServer[] = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' }
  ];
  if (env.VITE_TURN_URL && env.VITE_TURN_USER && env.VITE_TURN_PASS) {
    lista.push({ urls: env.VITE_TURN_URL, username: env.VITE_TURN_USER, credential: env.VITE_TURN_PASS });
  }
  return lista;
}

export function textoDoFim(fim: FimDaChamada, liguei: boolean): string {
  switch (fim) {
    case 'recusada': return 'Chamada recusada';
    case 'perdida': return liguei ? 'Não atendeu' : 'Chamada perdida';
    case 'falhou': return 'Não foi possível conectar. A rede de um dos dois bloqueou a conexão direta.';
    default: return 'Chamada encerrada';
  }
}
