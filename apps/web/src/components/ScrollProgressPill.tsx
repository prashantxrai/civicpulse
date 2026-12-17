'use client';

import React, { useEffect, useRef } from 'react';

export function ScrollProgressPill() {
  const barRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const update = () => {
      if (!barRef.current) return;
      const doc = document.documentElement;
      const max = Math.max(1, doc.scrollHeight - window.innerHeight);
      const pct = Math.min(1, Math.max(0, window.scrollY / max));
      barRef.current.style.transform = `scaleX(${pct.toFixed(4)})`;
    };

    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update, { passive: true });
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-50 h-[2px] bg-white/[0.06]"
    >
      <div
        ref={barRef}
        className="h-full origin-left bg-gradient-to-r from-[#64d2ff] via-[#0a84ff] to-[#30d158] shadow-[0_0_12px_rgba(100,210,255,0.75)] transition-transform duration-75"
        style={{ transform: 'scaleX(0)' }}
      />
    </div>
  );
}
