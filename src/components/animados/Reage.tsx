// Ícone que reage: pula ou balança quando `gatilho` muda (toque, aviso novo).
// Movimentos tirados dos ícones animados do Animate UI (https://animate-ui.com) — MIT + Commons Clause,
// Copyright (c) 2025 Elliot Sutton.
import React, { useEffect, useRef } from 'react';
import { m, useAnimationControls, type TargetAndTransition } from 'motion/react';

const MOVIMENTOS = {
  // coração do Animate UI: encolhe, cresce e volta
  pulo: { scale: [1, 0.9, 1.2, 1], transition: { duration: 0.6, ease: 'easeInOut' } },
  // sino/balão: balança de um lado para o outro
  balanco: { rotate: [0, -16, 14, -10, 6, 0], transition: { duration: 0.7, ease: 'easeInOut' } },
  // repostar: dá meia volta
  giro: { rotate: [0, 180], transition: { duration: 0.5, ease: 'easeInOut' } },
  // enviar: sai voando um pouco e volta
  voo: { x: [0, 5, -2, 0], y: [0, -5, 2, 0], transition: { duration: 0.5, ease: 'easeOut' } },
} satisfies Record<string, TargetAndTransition>;

export type Movimento = keyof typeof MOVIMENTOS;

export const Reage: React.FC<{ gatilho: unknown; movimento: Movimento; children: React.ReactNode; className?: string }> = ({ gatilho, movimento, children, className }) => {
  const controles = useAnimationControls();
  const primeira = useRef(true);
  useEffect(() => {
    if (primeira.current) { primeira.current = false; return; }
    void controles.start(MOVIMENTOS[movimento]).then(() => controles.set({ rotate: 0, scale: 1, x: 0, y: 0 }));
  }, [gatilho, movimento, controles]);
  return <m.span animate={controles} className={className} style={{ display: 'inline-flex' }}>{children}</m.span>;
};

/** Conta quantas vezes algo foi tocado, para usar como gatilho do Reage. */
export function useToques(): [number, () => void] {
  const [n, setN] = React.useState(0);
  return [n, () => setN((x) => x + 1)];
}

/** Gatilho que só muda quando o número sobe (aviso novo), não quando cai (lido). */
export function useQuandoSobe(valor: number): number {
  const anterior = useRef(valor);
  const [vezes, setVezes] = React.useState(0);
  useEffect(() => {
    if (valor > anterior.current) setVezes((v) => v + 1);
    anterior.current = valor;
  }, [valor]);
  return vezes;
}
