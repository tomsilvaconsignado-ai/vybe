import React, { useEffect, useState } from 'react';
import logoFullUrl from '../../assets/logo-full.png';

// Abertura com a marca: aparece uma vez por sessão e some sozinha (ou com um toque).
const SEEN_KEY = 'vybe_intro_seen';
const DURATION_MS = 1300;

const alreadySeen = () => {
  try {
    return sessionStorage.getItem(SEEN_KEY) === '1' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
};

export const IntroSplash: React.FC = () => {
  const [visible, setVisible] = useState(() => !alreadySeen());
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    try { sessionStorage.setItem(SEEN_KEY, '1'); } catch { /* navegação privada */ }
    const leave = window.setTimeout(() => setLeaving(true), DURATION_MS - 300);
    const hide = window.setTimeout(() => setVisible(false), DURATION_MS);
    return () => { window.clearTimeout(leave); window.clearTimeout(hide); };
  }, [visible]);

  if (!visible) return null;

  return (
    <div
      role="presentation"
      onClick={() => setVisible(false)}
      className={`fixed inset-0 z-[10000] bg-painel-baixo flex items-center justify-center transition-opacity duration-300 ${leaving ? 'opacity-0' : 'opacity-100'}`}
    >
      <span className="intro-logo relative block w-56 sm:w-72">
        <img src={logoFullUrl} alt="Vybelog" className="w-full select-none drop-shadow-[0_0_40px_rgba(208,23,189,0.35)]" draggable={false} />
        {/* brilho que passa por cima do logo (no formato do próprio logo) */}
        <span aria-hidden className="logo-brilho" style={{ WebkitMaskImage: `url(${logoFullUrl})`, maskImage: `url(${logoFullUrl})` }} />
      </span>
    </div>
  );
};
