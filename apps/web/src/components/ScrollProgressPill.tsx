'use client';

import React, { useEffect, useRef } from 'react';

export function ScrollProgressPill() {
  const barRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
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
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-50 h-[2px] bg-white/[0.06]"
    >
      <div
        ref={barRef}
        className="h-full origin-left bg-gradient-to-r from-[#c06b35] via-[#e8b48a] to-[#f4d4b8] will-change-transform"
        style={{ transform: 'scale3d(0, 1, 1)' }}
      />
    </div>
  );
}
