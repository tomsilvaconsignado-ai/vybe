// O que está esperando a pessoa no direct: conversas com mensagem não lida e pedidos de conversa
// recebidos. O pedido conta até ser aceito ou recusado (mesmo depois de aberto), para não sumir do
// contador e ficar esquecido na aba "Solicitações".
interface ConversaResumo { unreadCount: number; isPendingRequest: boolean; createdBy?: string }

export function contarPendencias(conversas: ConversaResumo[] | undefined, eu: string | undefined) {
  let naoLidas = 0, pedidos = 0;
  for (const c of Array.isArray(conversas) ? conversas : []) {
    if (!c) continue;
    if (c.isPendingRequest && c.createdBy !== eu) pedidos++;
    else naoLidas += c.unreadCount || 0;
  }
  return { naoLidas, pedidos, total: naoLidas + pedidos };
}
