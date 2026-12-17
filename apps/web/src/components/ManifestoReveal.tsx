'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowDown } from 'lucide-react';

const STATEMENT_WORDS = [
  'Indian',
  'cities',
  "don't",
  'lack',
  'citizen',
  'reports.',
  'They',
  'suffer',
  'from',
  'fragmented',
  'accountability',
  '—',
  'solved',
  'only',
  'when',
  'vision',
  'AI,',
  'DBSCAN',
  'spatial',
  'clusters,',
  'contractor',
  'warranties,',
  'and',
  'after-repair',
  'photo',
  'proof',
  'operate',
  'in',
  'one',
  'closed',
  'loop.',
];

export function ManifestoReveal() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const [litCount, setLitCount] = useState(STATEMENT_WORDS.length);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setLitCount(STATEMENT_WORDS.length);
      return;
    }

    let ticking = false;
    const update = () => {
      ticking = false;
      const el = sectionRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      // Illuminates smoothly from 0% to 100% as the section travels from 85% down to 32% of viewport height
      const raw = (vh * 0.85 - rect.top) / (vh * 0.55);
      const clamped = Math.max(0.15, Math.min(1, raw));
      setLitCount(Math.round(clamped * STATEMENT_WORDS.length));
    };

    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(update);
      }
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  return (
    <section
      ref={sectionRef}
      aria-label="CivicPulse Governance Statement"
      className="relative border-y border-white/10 bg-[#050811]"
    >
      {/* Architectural Micro-Label Header Bar */}
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-4 font-mono text-[11px] uppercase tracking-[0.18em] text-white/50 sm:px-8">
        <span>BLR-W080 · PMC-W012 · IMC-W034</span>
        <a
          href="#how-it-works"
          className="inline-flex items-center gap-2 text-white/80 transition hover:text-[#64d2ff]"
        >
          <span className="flex h-5 w-5 items-center justify-center rounded-full border border-white/25 bg-white/10">
            <ArrowDown className="h-3 w-3" />
          </span>
          Scroll to inspect architecture
        </a>
        <span>Closed-Loop Municipal OS · India</span>
      </div>

      {/* Scroll-Illuminated Manifesto Copy */}
      <div className="mx-auto max-w-[980px] px-5 py-20 text-center sm:px-8 sm:py-28">
        <p className="font-display text-2xl font-medium leading-[1.34] tracking-[-0.028em] sm:text-4xl lg:text-[44px]">
          {STATEMENT_WORDS.map((word, idx) => {
            const isHighlighted = idx < litCount;
            const isAccent = idx >= STATEMENT_WORDS.length - 3;
            return (
              <span
                key={`${word}-${idx}`}
                className={`transition-colors duration-300 ${
                  isHighlighted
                    ? isAccent
                      ? 'font-serif-accent text-[#64d2ff]'
                      : 'text-white'
                    : 'text-white/22'
                }`}
              >
                {word}
                {idx < STATEMENT_WORDS.length - 1 ? ' ' : ''}
              </span>
            );
          })}
        </p>
        <p className="mx-auto mt-7 max-w-xl text-sm leading-relaxed text-white/55 sm:text-base">
          Unified infrastructure intelligence across{' '}
          <span className="text-white/85">Bengaluru, Pune &amp; Indore</span> — engineered to cut
          redundant field dispatches and enforce contractor quality warranties.
        </p>
      </div>
    </section>
  );
}
