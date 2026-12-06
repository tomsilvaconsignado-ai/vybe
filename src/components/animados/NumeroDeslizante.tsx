// Número que "rola" até o valor novo, como placar.
// Adaptado do Sliding Number do Animate UI (https://animate-ui.com) — MIT + Commons Clause,
// Copyright (c) 2025 Elliot Sutton. Mudanças: alturas em em (sem medir o DOM), cada casa
// gira para a frente (9 → 10 sobe uma casa em vez de voltar), separador de milhar pt-BR e
// leitores de tela recebem o número inteiro.
import React, { useEffect } from 'react';
import { m, useSpring, useTransform, type MotionValue } from 'motion/react';

const MOLA = { stiffness: 200, damping: 22, mass: 0.4 };

function Digito({ valor, n }: { valor: MotionValue<number>; n: number }) {
  const y = useTransform(valor, (atual) => {
    const casa = ((atual % 10) + 10) % 10;
    let deslocamento = (10 + n - casa) % 10;
    if (deslocamento > 5) deslocamento -= 10;
    return `${deslocamento}em`;
  });
  return (
    <m.span style={{ y, position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      {n}
    </m.span>
  );
}

function Rolo({ valor, casa }: { valor: number; casa: number }) {
  // alvo contínuo (não só o dígito): 19 → 20 gira a dezena uma casa para a frente
  const alvo = Math.floor(valor / casa);
  const animado = useSpring(alvo, MOLA);
  useEffect(() => { animado.set(alvo); }, [alvo, animado]);
  return (
    // "clip" (não "hidden") mantém a linha de base do texto; o 0 invisível dá largura e altura
    <span style={{ position: 'relative', display: 'inline-block', width: '1ch', lineHeight: 1, overflowY: 'clip', overflowX: 'visible' }}>
      <span style={{ visibility: 'hidden' }}>0</span>
      {Array.from({ length: 10 }, (_, n) => <Digito key={n} valor={animado} n={n} />)}
    </span>
  );
}

export const NumeroDeslizante: React.FC<{ valor: number; className?: string }> = ({ valor, className }) => {
  const inteiro = Math.max(0, Math.floor(valor || 0));
  const casas = String(inteiro).length;
  return (
    <span className={className} style={{ display: 'inline-flex', alignItems: 'baseline', fontVariantNumeric: 'tabular-nums' }}>
      <span className="sr-only">{inteiro.toLocaleString('pt-BR')}</span>
      <span aria-hidden style={{ display: 'inline-flex', alignItems: 'baseline' }}>
        {Array.from({ length: casas }, (_, i) => {
          const aDireita = casas - i - 1;
          const casa = Math.pow(10, aDireita);
          return (
            <React.Fragment key={casa}>
              <Rolo valor={inteiro} casa={casa} />
              {aDireita > 0 && aDireita % 3 === 0 && <span>.</span>}
            </React.Fragment>
          );
        })}
      </span>
    </span>
  );
};

/** Contador de avisos (bolinha): rola até o limite e depois mostra "9+"/"99+". */
export const ContadorDeAvisos: React.FC<{ valor: number; limite: number }> = ({ valor, limite }) =>
  valor > limite ? <>{limite}+</> : <NumeroDeslizante valor={valor} />;
