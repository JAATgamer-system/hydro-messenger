'use client';
import { useEffect } from 'react';

/**
 * v5.0 liquid glass — pointer parallax for the aurora/light-orb layers.
 * Writes --z-mx / --z-my CSS vars; the fixed layers translate smoothly.
 * Disabled for touch pointers and prefers-reduced-motion.
 */
export default function Parallax() {
  useEffect(() => {
    try {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      if (window.matchMedia('(pointer: coarse)').matches) return;
    } catch { return; }
    let raf = 0;
    const onMove = (e: PointerEvent) => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const x = (e.clientX / window.innerWidth - 0.5) * 26;
        const y = (e.clientY / window.innerHeight - 0.5) * 20;
        const root = document.documentElement;
        root.style.setProperty('--z-mx', `${x.toFixed(1)}px`);
        root.style.setProperty('--z-my', `${y.toFixed(1)}px`);
      });
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onMove);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);
  return null;
}
