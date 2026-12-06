import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { m } from 'motion/react';

// Foto que cresce do próprio lugar no feed até ocupar a tela e volta ao fechar
// (no estilo do Morphing Dialog do Motion Primitives). A caixa mantém a proporção 4:5 do feed,
// então a animação é só posição e escala, sem deformar a imagem.

type Caixa = { x: number; y: number; w: number; h: number };

const caixaFinal = (): Caixa => {
  const vw = window.innerWidth, vh = window.innerHeight;
  const w = Math.min(vw, (vh - 24) * 0.8, 720), h = w * 1.25;
  return { x: (vw - w) / 2, y: (vh - h) / 2, w, h };
};

// transformação que leva a caixa final até a caixa de origem
const ateOrigem = (o: DOMRect | null, f: Caixa) => o
  ? { x: o.left + o.width / 2 - (f.x + f.w / 2), y: o.top + o.height / 2 - (f.y + f.h / 2), scale: o.width / f.w, borderRadius: 0 }
  : { x: 0, y: 24, scale: 0.92, opacity: 0 };

const MOLA = { type: 'spring', stiffness: 380, damping: 36, mass: 0.9 } as const;

export const FotoAmpliada: React.FC<{
  urlLeve: string; urlOriginal: string; alt: string;
  origem: () => DOMRect | null; aoFechar: () => void;
}> = ({ urlLeve, urlOriginal, alt, origem, aoFechar }) => {
  const [final] = useState(caixaFinal);
  const [inicio] = useState(() => ateOrigem(origem(), final));
  const [saindo, setSaindo] = useState<ReturnType<typeof ateOrigem> | null>(null);
  const [originalPronta, setOriginalPronta] = useState(false);
  const fechar = useRef<() => void>(() => {});
  fechar.current = () => { if (!saindo) setSaindo(ateOrigem(origem(), final)); };

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') fechar.current(); };
    document.addEventListener('keydown', tecla);
    const antes = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', tecla); document.body.style.overflow = antes; };
  }, []);
  const botao = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => { botao.current?.focus({ preventScroll: true }); }, []);

  return createPortal(
    <div className="fixed inset-0 z-[9000]" role="dialog" aria-modal="true" aria-label={alt}>
      <m.div
        className="absolute inset-0 bg-black/90"
        initial={{ opacity: 0 }} animate={{ opacity: saindo ? 0 : 1 }} transition={{ duration: 0.25 }}
      />
      <button ref={botao} type="button" onClick={() => fechar.current()} aria-label="Fechar foto" className="absolute inset-0 w-full h-full cursor-zoom-out" />
      <m.div
        className="absolute overflow-hidden pointer-events-none bg-black"
        style={{ left: final.x, top: final.y, width: final.w, height: final.h, transformOrigin: '50% 50%' }}
        initial={inicio}
        animate={saindo ?? { x: 0, y: 0, scale: 1, opacity: 1, borderRadius: 16 }}
        transition={MOLA}
        // só quando termina a volta (a abertura interrompida também avisa que terminou)
        onAnimationComplete={(alvo) => { if (saindo && alvo === saindo) aoFechar(); }}
      >
        <img src={urlLeve} alt="" className="absolute inset-0 w-full h-full object-cover" draggable={false} />
        {urlOriginal !== urlLeve && (
          <img src={urlOriginal} alt={alt} onLoad={() => setOriginalPronta(true)} draggable={false}
            className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-200 ${originalPronta ? 'opacity-100' : 'opacity-0'}`} />
        )}
      </m.div>
    </div>,
    document.body,
  );
};
