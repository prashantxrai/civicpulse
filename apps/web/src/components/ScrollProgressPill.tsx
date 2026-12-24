'use client';

import React, { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';

export function ScrollProgressPill() {
  const pathname = usePathname();
  const barRef = useRef<HTMLDivElement | null>(null);
  const isEmbedRoute = pathname?.startsWith('/embed');

  useEffect(() => {
    if (isEmbedRoute) return;
    let rafId = 0;
    let maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);

    const measure = () => {
      maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    };

    const draw = () => {
      rafId = 0;
      if (!barRef.current) return;
      const pct = Math.min(1, Math.max(0, window.scrollY / maxScroll));
      barRef.current.style.transform = `scale3d(${pct.toFixed(4)}, 1, 1)`;
    };

    const onScroll = () => {
      if (!rafId) rafId = requestAnimationFrame(draw);
    };

    const ro = new ResizeObserver(() => {
      measure();
      onScroll();
    });
    ro.observe(document.documentElement);

    measure();
    draw();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', measure, { passive: true });

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', measure);
    };
  }, [isEmbedRoute]);

  if (isEmbedRoute) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-[60] h-[2px] bg-slate-900/5"
    >
      <div
        ref={barRef}
        className="h-full origin-left bg-gradient-to-r from-[#ff4f00] via-[#06b6d4] to-[#059669] will-change-transform"
        style={{ transform: 'scale3d(0, 1, 1)' }}
      />
    </div>
  );
}
