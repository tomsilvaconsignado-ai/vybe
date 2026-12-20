import type { UserProfile } from '../types';

// Casais, mulheres e perfis conjuntos já começam recebendo pedidos só de verificados ou de quem seguem
// (mesma regra de public.recebe_pedido_de no banco)
export const filtraPedidosPorPadrao = (tipo: UserProfile['profileType']) =>
  tipo === 'couple' || tipo === 'single_female' || tipo === 'joint_profile' || tipo === 'polyamorous';

export const pedidosFiltradosEfetivo = (p: Pick<UserProfile, 'profileType' | 'pedidosFiltrados'>) =>
  p.pedidosFiltrados ?? filtraPedidosPorPadrao(p.profileType);
