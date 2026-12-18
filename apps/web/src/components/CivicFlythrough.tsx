'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, ArrowDown, ShieldAlert } from 'lucide-react';
import type { AnalyticsPayload } from '@/lib/api';
import { CITIES, getCityConfig, type CityId } from '@/lib/cities';

interface CivicFlythroughProps {
  activeCity: CityId;
  onSelectCity: (city: CityId) => void;
  analytics: AnalyticsPayload | null;
  wardsCount: number;
}

function clamp(v: number, min = 0, max = 1): number {
  return Math.max(min, Math.min(max, v));
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp((x - e0) / Math.max(0.0001, e1 - e0));
  return t * t * (3 - 2 * t);
}

const PLAN_CARDS = [
  {
    id: 'citizen',
    title: 'CITIZEN',
    subtitle: 'PWA + WHATSAPP INTAKE',
    desc: 'Capture street issues online, offline, or via WhatsApp with automatic GPS lock.',
    photo: '/uploads/seed/pothole_before.png',
    cta: 'Launch Reporter',
    href: '/report',
    variant: 'apricot' as const,
    baseScale: 0.84,
    enterAt: 5.85,
  },
  {
    id: 'authority',
    title: 'COMMAND',
    subtitle: 'MULTI-CITY GIS SUITE',
    desc: 'Dispatch field engineers across 16 wards and export formula-safe CSV audit briefs.',
    photo: '/uploads/seed/manhole_before.png',
    cta: 'Open Command Hub',
    href: '/dashboard',
    variant: 'outline' as const,
    baseScale: 0.92,
    enterAt: 6.05,
  },
  {
    id: 'warranty',
    title: 'WARRANTY',
    subtitle: '180-DAY ESCROW LEDGER',
    desc: 'Auto-freeze contractor payouts whenever repaired streets fail again within 45 m.',
    photo: '/uploads/seed/pothole_after.png',
    cta: 'Inspect Ledger',
    href: '/reports/rep-1001',
    variant: 'apricot' as const,
    baseScale: 1.0,
    enterAt: 6.25,
    highlight: true,
  },
];

export function CivicFlythrough({
  activeCity,
  onSelectCity,
  analytics,
  wardsCount,
}: CivicFlythroughProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const corridorWrapRef = useRef<HTMLDivElement | null>(null);
  const corridorImgRef = useRef<HTMLImageElement | null>(null);
  const corridorDimRef = useRef<HTMLDivElement | null>(null);
  const turnGlowRef = useRef<HTMLDivElement | null>(null);
  const overheadWrapRef = useRef<HTMLDivElement | null>(null);
  const overheadImgRef = useRef<HTMLImageElement | null>(null);
  const signARef = useRef<HTMLDivElement | null>(null);
  const signBRef = useRef<HTMLDivElement | null>(null);
  const heroRef = useRef<HTMLDivElement | null>(null);
  const wallRef = useRef<HTMLDivElement | null>(null);
  const zoneRef = useRef<HTMLDivElement | null>(null);
  const fanWrapRef = useRef<HTMLDivElement | null>(null);
  const planRefs = useRef<Array<HTMLElement | null>>([]);
  const overheadUiRef = useRef<HTMLDivElement | null>(null);
  const slide1ScaleRef = useRef<HTMLDivElement | null>(null);

  const lastDotRef = useRef(0);
  const lastAutoSlideRef = useRef<0 | 1>(0);
  const inOverheadRef = useRef(false);

  const [activeStageDot, setActiveStageDot] = useState(0);
  const [autoSlide, setAutoSlide] = useState<0 | 1>(0);
  const [inOverhead, setInOverhead] = useState(false);
  const [manualSlide, setManualSlide] = useState<0 | 1 | null>(null);

  const cityConfig = getCityConfig(activeCity);
  const summary = analytics?.summary;
  const overviewSlide: 0 | 1 = inOverhead && manualSlide !== null ? manualSlide : autoSlide;

  const applyReelFrame = useCallback((reel: number) => {
    const heroExit = smoothstep(0.65, 1.35, reel);
    const corridorProgress = clamp(reel / 4.3);
    const turn = smoothstep(2.7, 4.35, reel);
    const wallIn = smoothstep(3.25, 4.1, reel);
    const wallOut = smoothstep(5.9, 6.45, reel);
    const wallAlpha = wallIn * (1 - wallOut);

    const zoneIn = smoothstep(3.85, 4.3, reel);
    const zoneOut = smoothstep(5.85, 6.3, reel);
    const zoneAlpha = zoneIn * (1 - zoneOut);

    const fanIn = smoothstep(5.7, 6.2, reel);
    const fanExit = smoothstep(7.35, 7.95, reel);
    const fanAlpha = fanIn * (1 - fanExit);

    const overheadReveal = smoothstep(7.55, 8.35, reel);

    // 1. Background Corridor & Scrim (pure compositor ops: transform + opacity)
    if (corridorWrapRef.current) {
      corridorWrapRef.current.style.opacity = (1 - overheadReveal).toFixed(3);
    }
    if (corridorImgRef.current) {
      const corridorScale = 1 + corridorProgress * 1.15 + turn * 0.18;
      const corridorPanX = -turn * 14;
      corridorImgRef.current.style.transform = `translate3d(${corridorPanX.toFixed(2)}%, 0, 0) scale(${corridorScale.toFixed(3)})`;
    }
    if (corridorDimRef.current) {
      corridorDimRef.current.style.opacity = (turn * 0.34).toFixed(3);
    }
    if (turnGlowRef.current) {
      turnGlowRef.current.style.opacity = (turn * (1 - overheadReveal) * 0.44).toFixed(3);
    }

    // 2. Overhead Cutaway Diorama
    if (overheadWrapRef.current) {
      overheadWrapRef.current.style.opacity = overheadReveal.toFixed(3);
    }
    if (overheadImgRef.current) {
      const overheadScale = 1.46 - overheadReveal * 0.46;
      overheadImgRef.current.style.transform = `translate3d(0, 0, 0) scale(${overheadScale.toFixed(3)})`;
    }

    // 3. Corridor Z-Projected Signs (zero per-frame blur filter)
    if (signARef.current) {
      const q = (reel - 0.15) / 1.9;
      if (q >= 0 && q < 0.94) {
        const s = 1 / Math.max(0.08, 1 - q);
        const alpha =
          q < 0.08 ? smoothstep(0, 0.08, q) : s > 4.2 ? 1 - smoothstep(4.2, 6.8, s) : 1;
        signARef.current.style.visibility = alpha > 0.01 ? 'visible' : 'hidden';
        signARef.current.style.opacity = clamp(alpha).toFixed(3);
        signARef.current.style.transform = `translate3d(-50%, -${(q * 140).toFixed(1)}px, 0) scale(${Math.min(7, s).toFixed(3)})`;
      } else {
        signARef.current.style.visibility = 'hidden';
      }
    }

    if (signBRef.current) {
      const q = (reel - 1.5) / 2.2;
      if (q >= 0 && q < 0.94) {
        const s = 1 / Math.max(0.08, 1 - q);
        const alpha =
          q < 0.1 ? smoothstep(0, 0.1, q) : s > 4.2 ? 1 - smoothstep(4.2, 6.8, s) : 1;
        signBRef.current.style.visibility = alpha > 0.01 ? 'visible' : 'hidden';
        signBRef.current.style.opacity = clamp(alpha).toFixed(3);
        signBRef.current.style.transform = `translate3d(calc(-50% + ${(turn * 420).toFixed(1)}px), -${(q * 140).toFixed(1)}px, 0) scale(${Math.min(7, s).toFixed(3)})`;
      } else {
        signBRef.current.style.visibility = 'hidden';
      }
    }

    // 4. Hero Foreground
    if (heroRef.current) {
      const heroOpacity = clamp(1 - heroExit);
      heroRef.current.style.opacity = heroOpacity.toFixed(3);
      heroRef.current.style.transform = `translate3d(-${(heroExit * 220).toFixed(1)}px, ${(heroExit * 110).toFixed(1)}px, 0) scale(${(1 + heroExit * 0.65).toFixed(3)})`;
      heroRef.current.style.visibility = heroOpacity > 0.02 ? 'visible' : 'hidden';
      heroRef.current.style.pointerEvents = heroExit > 0.85 ? 'none' : 'auto';
    }

    // 5. Right Wall Slogan
    if (wallRef.current) {
      wallRef.current.style.visibility = wallAlpha > 0.01 ? 'visible' : 'hidden';
      wallRef.current.style.opacity = clamp(wallAlpha).toFixed(3);
      wallRef.current.style.transform = `translate3d(-${(wallOut * 160).toFixed(1)}px, 0, 0) perspective(900px) rotateY(-10deg)`;
    }

    // 6. AI Triage Zone Card
    if (zoneRef.current) {
      zoneRef.current.style.visibility = zoneAlpha > 0.01 ? 'visible' : 'hidden';
      zoneRef.current.style.opacity = clamp(zoneAlpha).toFixed(3);
      zoneRef.current.style.pointerEvents = zoneAlpha > 0.3 ? 'auto' : 'none';
      zoneRef.current.style.transform = `translate3d(-${(zoneOut * 150).toFixed(1)}px, -50%, 0) scale(${(0.94 + zoneIn * 0.06).toFixed(3)}) perspective(1000px) rotateY(14deg)`;
    }

    // 7. 3-Card Z-Depth Fan
    if (fanWrapRef.current) {
      const showFan = reel >= 5.65 && reel <= 8.2 && fanAlpha > 0.01;
      fanWrapRef.current.style.visibility = showFan ? 'visible' : 'hidden';
      fanWrapRef.current.style.opacity = clamp(fanAlpha).toFixed(3);
      fanWrapRef.current.style.pointerEvents = fanAlpha > 0.3 ? 'auto' : 'none';
      fanWrapRef.current.style.transform = `translate3d(-${(fanExit * 180).toFixed(1)}px, ${(fanExit * 110).toFixed(1)}px, 0) scale(${(1 - fanExit * 0.42).toFixed(3)})`;

      if (showFan) {
        PLAN_CARDS.forEach((card, idx) => {
          const el = planRefs.current[idx];
          if (!el) return;
          const cardIn = smoothstep(card.enterAt, card.enterAt + 0.55, reel);
          const liftScale = card.baseScale * (0.9 + cardIn * 0.1);
          el.style.opacity = clamp(cardIn).toFixed(3);
          el.style.transform = `perspective(1200px) rotateY(-16deg) translate3d(0, ${((1 - cardIn) * 32).toFixed(1)}px, 0) scale(${liftScale.toFixed(3)})`;
        });
      }
    }

    // 8. Overhead UI & Zoom-in Slide 1
    if (overheadUiRef.current) {
      overheadUiRef.current.style.visibility = overheadReveal > 0.05 ? 'visible' : 'hidden';
      overheadUiRef.current.style.opacity = overheadReveal.toFixed(3);
      overheadUiRef.current.style.pointerEvents = overheadReveal > 0.35 ? 'auto' : 'none';
    }
    if (slide1ScaleRef.current) {
      const s = 1.2 - smoothstep(7.6, 8.25, reel) * 0.2;
      slide1ScaleRef.current.style.transform = `translate3d(0, 0, 0) scale(${s.toFixed(3)})`;
    }

    // Update tiny discrete React indicators ONLY when crossing thresholds (4x max across whole runway)
    const nextDot = reel < 3.2 ? 0 : reel < 5.9 ? 1 : reel < 7.6 ? 2 : 3;
    if (nextDot !== lastDotRef.current) {
      lastDotRef.current = nextDot;
      setActiveStageDot(nextDot);
    }

    const nextSlide: 0 | 1 = reel >= 8.85 ? 1 : 0;
    if (nextSlide !== lastAutoSlideRef.current) {
      lastAutoSlideRef.current = nextSlide;
      setAutoSlide(nextSlide);
    }

    const nextInOverhead = reel >= 7.6;
    if (nextInOverhead !== inOverheadRef.current) {
      inOverheadRef.current = nextInOverhead;
      setInOverhead(nextInOverhead);
      if (!nextInOverhead) {
        setManualSlide(null);
      }
    }
  }, []);

  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      applyReelFrame(8.9);
      return;
    }

    let trackTop = 0;
    let scrollable = 1;
    let rafId = 0;

    const measure = () => {
      const el = trackRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      trackTop = rect.top + window.scrollY;
      scrollable = Math.max(1, el.offsetHeight - window.innerHeight);
    };

    const draw = () => {
      rafId = 0;
      const scrolled = clamp((window.scrollY - trackTop) / scrollable);
      applyReelFrame(scrolled * 9.8);
    };

    const kick = () => {
      if (!rafId) rafId = requestAnimationFrame(draw);
    };

    const ro = new ResizeObserver(() => {
      measure();
      kick();
    });
    if (trackRef.current) ro.observe(trackRef.current);

    measure();
    draw();

    window.addEventListener('scroll', kick, { passive: true });
    window.addEventListener('resize', measure, { passive: true });
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener('scroll', kick);
      window.removeEventListener('resize', measure);
    };
  }, [applyReelFrame]);

  const jumpToReel = (tTarget: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const trackTop = rect.top + window.scrollY;
    const scrollable = Math.max(1, el.offsetHeight - window.innerHeight);
    const destY = trackTop + (tTarget / 9.8) * scrollable;

    if (window.__civicLenis) {
      window.__civicLenis.scrollTo(destY, { duration: 1.05 });
    } else {
      window.scrollTo({ top: destY, behavior: 'smooth' });
    }
  };

  return (
    <section
      ref={trackRef}
      id="flythrough-track"
      aria-label="CivicPulse Urban Flythrough Experience"
      className="relative bg-[#150b04]"
      style={{ height: '420vh' }}
    >
      <div className="sticky top-0 h-[100dvh] w-full overflow-hidden bg-[#150b04]">
        {/* BACKGROUND PLANE A: Symmetrical Copper Street Corridor (100% GPU compositor path) */}
        <div
          ref={corridorWrapRef}
          className="cp-fly-layer pointer-events-none absolute inset-0 overflow-hidden"
          style={{ opacity: 1 }}
        >
          <img
            ref={corridorImgRef}
            src="/images/city-corridor-flythrough.jpg"
            alt="Urban smart-city corridor illuminated with warm copper lighting"
            decoding="sync"
            loading="eager"
            className="cp-fly-layer h-full w-full object-cover object-center"
            style={{ transform: 'translate3d(0, 0, 0) scale(1)' }}
          />
          <div
            ref={corridorDimRef}
            className="pointer-events-none absolute inset-0 bg-[#150b04]"
            style={{ opacity: 0 }}
          />
          <div
            ref={turnGlowRef}
            className="pointer-events-none absolute inset-0"
            style={{
              opacity: 0,
              background:
                'radial-gradient(60% 55% at 50% 45%, rgba(192, 107, 53, 0.25) 0%, rgba(21, 11, 4, 0.92) 78%)',
            }}
          />
        </div>

        {/* BACKGROUND PLANE B: Overhead Orthographic Cutaway Diorama */}
        <div
          ref={overheadWrapRef}
          className="cp-fly-layer pointer-events-none absolute inset-0 overflow-hidden bg-[#150b04]"
          style={{ opacity: 0 }}
        >
          <img
            ref={overheadImgRef}
            src="/images/city-overhead-cutaway.jpg"
            alt="Overhead architectural cutaway view of an instrumented city transit plaza"
            decoding="sync"
            loading="eager"
            className="cp-fly-layer h-full w-full object-cover object-center"
            style={{ transform: 'translate3d(0, 0, 0) scale(1.46)' }}
          />
        </div>

        {/* Dual Architectural Dark-Copper Vignettes */}
        <div className="cp-vignette pointer-events-none absolute inset-0 z-[2]" aria-hidden="true" />

        {/* STAGE 2: PERSPECTIVE CORRIDOR HANGING SIGNS */}
        <div
          ref={signARef}
          aria-hidden="true"
          className="cp-fly-layer pointer-events-none absolute top-[45%] left-1/2 z-[4] text-center"
          style={{ opacity: 0, visibility: 'hidden' }}
        >
          <div className="font-display text-3xl font-bold uppercase tracking-tight text-white drop-shadow-[0_10px_28px_rgba(0,0,0,0.65)] sm:text-4xl">
            CIVICPULSE
          </div>
          <div className="mt-1 font-display text-[11px] font-semibold uppercase tracking-[0.34em] text-[#e8b48a]/95">
            SMART CORRIDOR OS
          </div>
        </div>

        <div
          ref={signBRef}
          aria-hidden="true"
          className="cp-fly-layer pointer-events-none absolute top-[46%] left-1/2 z-[4] text-center"
          style={{ opacity: 0, visibility: 'hidden' }}
        >
          <div className="font-display text-2xl font-bold uppercase leading-[0.95] text-white drop-shadow-[0_10px_28px_rgba(0,0,0,0.65)] sm:text-3xl">
            EVERY WARD.
            <br />
            <span className="text-[#e8b48a]">EVERY FIX.</span>
          </div>
        </div>

        {/* STAGE 1: FIXED SKEWED HERO HEADLINE + CITY TENANT SELECTOR */}
        <div
          ref={heroRef}
          className="cp-fly-layer absolute inset-x-0 bottom-0 z-[10] px-5 pb-20 sm:px-10 md:pb-10"
          style={{ transformOrigin: '0 100%' }}
        >
          <div className="mx-auto flex max-w-[1440px] flex-col justify-between gap-6 md:flex-row md:items-end">
            <div className="max-w-2xl">
              {/* Live Working Prototype & Creator Attribution Pill */}
              <div className="mb-3 inline-flex flex-wrap items-center gap-2 rounded-full border border-[#e8b48a]/35 bg-[#150b04]/85 px-3.5 py-1 font-mono text-[10px] uppercase tracking-[0.16em] text-[#e8b48a] backdrop-blur-md">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#30d158] shadow-[0_0_8px_#30d158]" />
                <span>Live Prototype</span>
                <span className="text-white/35">·</span>
                <span className="text-white/95">Prashant Rai, CSE Engineer</span>
              </div>

              {/* Multi-City Tenant Switcher Pills */}
              <div
                className="mb-4 flex flex-wrap items-center gap-2"
                role="group"
                aria-label="Select city tenant"
              >
                {CITIES.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onSelectCity(c.id)}
                    className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold tracking-wide transition ${
                      activeCity === c.id
                        ? 'bg-[#e8b48a] text-[#2a1406] shadow-[0_0_22px_rgba(232,180,138,0.45)]'
                        : 'border border-[#e8b48a]/30 bg-[#150b04]/85 text-white/85 hover:border-[#e8b48a]/65 hover:text-white'
                    }`}
                  >
                    {c.name} · {c.authority}
                  </button>
                ))}
              </div>

              {/* Skewed 3-line Display Headline */}
              <h1
                className="font-display text-[44px] font-extrabold uppercase leading-[0.9] tracking-[-0.02em] text-white drop-shadow-[0_14px_38px_rgba(0,0,0,0.68)] sm:text-[68px] lg:text-[84px]"
                style={{
                  transform: 'perspective(1400px) rotateY(14deg) rotateZ(-2.6deg)',
                  transformOrigin: '0 100%',
                }}
              >
                SAFER
                <br />
                STREETS
                <br />
                <span className="text-[#e8b48a]">START HERE.</span>
              </h1>

              <p className="mt-4 max-w-lg text-sm leading-relaxed text-white/85 sm:text-base">
                {cityConfig.name} ({cityConfig.authority}) spatial AI command — detect street hazards,
                suppress duplicate dispatches, and verify every contractor repair.
              </p>

              <div className="mt-5 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => jumpToReel(4.4)}
                  className="cursor-pointer rounded-full bg-[#e8b48a] px-6 py-3 text-sm font-semibold text-[#2a1406] shadow-[0_12px_28px_rgba(192,107,53,0.45)] transition hover:brightness-105"
                >
                  Scroll Flythrough ↓
                </button>
                <a
                  href="#live-map"
                  className="rounded-full border border-[#e8b48a]/55 bg-[#150b04]/80 px-5 py-3 text-sm font-medium text-white transition hover:border-[#e8b48a] hover:bg-[#150b04]"
                >
                  Skip to {cityConfig.authority} Live Map
                </a>
                <a
                  href="#live-workbench"
                  className="rounded-full border border-[#30d158]/40 bg-[#150b04]/80 px-4 py-3 font-mono text-xs font-medium text-[#30d158] transition hover:border-[#30d158] hover:bg-[#150b04]"
                >
                  Live Backend Console
                </a>
              </div>
            </div>

            {/* Compact Ambient Telemetry Chip bottom-right */}
            <div className="copper-surface hidden max-w-xs space-y-2 p-4 text-xs sm:block">
              <div className="flex items-center justify-between gap-4">
                <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#e8b48a]">
                  Live {cityConfig.authority} Status
                </span>
                <span className="h-2 w-2 rounded-full bg-[#30d158] shadow-[0_0_8px_#30d158]" />
              </div>
              <div className="grid grid-cols-2 gap-3 pt-1 font-mono">
                <div>
                  <span className="text-[11px] text-white/55">Open Issues</span>
                  <p className="text-lg font-semibold text-white">{summary?.open_reports ?? 0}</p>
                </div>
                <div>
                  <span className="text-[11px] text-white/55">Urgent / Clusters</span>
                  <p className="text-lg font-semibold text-[#e8b48a]">
                    {summary?.urgent_open ?? 0} / {summary?.hotspot_count ?? 0}
                  </p>
                </div>
              </div>
              <div className="border-t border-[#e8b48a]/16 pt-2 font-mono text-[10px] text-white/60">
                Built by <span className="text-white/90">Prashant Rai</span> · CSE Engineer
              </div>
            </div>
          </div>
        </div>

        {/* STAGE 3: ANGLED WALL SLOGAN + EXPANDABLE COPPER ZONE CARD */}
        <div
          ref={wallRef}
          aria-hidden="true"
          className="cp-fly-layer pointer-events-none absolute top-[28%] right-[7%] z-[5] hidden text-left md:block"
          style={{ opacity: 0, visibility: 'hidden' }}
        >
          <p className="font-display text-5xl font-extrabold uppercase leading-[0.88] text-white/90 drop-shadow-[0_12px_36px_rgba(0,0,0,0.65)] lg:text-[74px]">
            ZERO
            <br />
            BLIND
            <br />
            <span className="text-[#e8b48a]">SPOTS.</span>
          </p>
        </div>

        <div
          ref={zoneRef}
          className="cp-zone cp-fly-layer copper-glass absolute top-1/2 left-[6%] z-[12] w-[min(340px,88vw)] p-6 sm:left-[8%]"
          style={{ opacity: 0, visibility: 'hidden', pointerEvents: 'none' }}
        >
          <div className="mb-3 overflow-hidden rounded-xl border border-[#e8b48a]/25">
            <img
              src="/uploads/seed/pothole_before.png"
              alt="Road crater analyzed by CivicPulse Vision AI"
              className="h-28 w-full object-cover"
            />
          </div>
          <h3 className="font-display text-2xl font-extrabold uppercase leading-[1.02] text-white">
            AI TRIAGE
            <br />
            ZONE
          </h3>
          <p className="mt-2 text-xs leading-relaxed text-white/80 sm:text-[13px]">
            Multimodal Vision AI, 64-dim duplicate embeddings, and DBSCAN spatial hotspots active
            across {wardsCount || 8} {cityConfig.name} wards.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Link
              href="/report"
              className="rounded-full bg-[#e8b48a] px-5 py-2 text-xs font-semibold text-[#2a1406] transition hover:brightness-105"
            >
              Explore
            </Link>
            <span className="font-mono text-[11px] text-[#e8b48a]">Hover card ↑</span>
          </div>

          <div className="cp-zone-drawer">
            <div className="pt-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#e8b48a]">
                START AN INSTANT AUDIT
              </p>
              <div className="mt-2.5 flex items-center gap-2">
                <Link
                  href="/report"
                  className="rounded-full border border-white/70 px-4 py-1.5 text-xs font-medium text-white transition hover:bg-white hover:text-[#150b04]"
                >
                  File Hazard
                </Link>
                <Link
                  href="/dashboard"
                  className="text-xs font-medium text-[#e8b48a] hover:underline"
                >
                  Open Dispatch →
                </Link>
              </div>
            </div>
          </div>
        </div>

        {/* STAGE 4: 3-CARD RECEDING Z-DEPTH FAN */}
        <div
          ref={fanWrapRef}
          className="cp-fly-layer absolute inset-0 z-[14] flex items-center justify-center px-4 sm:justify-end sm:pr-[8%]"
          style={{ opacity: 0, visibility: 'hidden', pointerEvents: 'none' }}
        >
          <div className="flex items-center justify-center" style={{ perspective: '1200px' }}>
            {PLAN_CARDS.map((card, idx) => (
              <article
                key={card.id}
                ref={(el) => {
                  planRefs.current[idx] = el;
                }}
                className={`cp-plan-card copper-surface relative flex w-[185px] shrink-0 flex-col p-3.5 will-change-transform sm:w-[240px] ${
                  idx < 2 ? '-mr-14 sm:-mr-4' : 'z-[2]'
                } ${card.highlight ? 'cp-plan-lift border-[#e8b48a]/55' : ''}`}
              >
                <div className="overflow-hidden rounded-[10px] border border-[#e8b48a]/25">
                  <img
                    src={card.photo}
                    alt={card.title}
                    className="h-28 w-full object-cover sm:h-36"
                  />
                </div>
                <h4 className="mt-3 font-display text-lg font-extrabold uppercase text-white sm:text-[22px]">
                  {card.title}
                </h4>
                <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#e8b48a] sm:text-[11px]">
                  {card.subtitle}
                </p>
                <p className="mt-2 line-clamp-3 text-[11px] leading-relaxed text-white/75 sm:text-xs">
                  {card.desc}
                </p>
                <div className="mt-auto pt-3">
                  <Link
                    href={card.href}
                    className={`flex h-9 w-full items-center justify-center rounded-full text-xs font-semibold transition ${
                      card.variant === 'apricot'
                        ? 'bg-[#e8b48a] text-[#2a1406] hover:brightness-105'
                        : 'border border-white/70 text-white hover:bg-white hover:text-[#150b04]'
                    }`}
                  >
                    {card.cta}
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </div>

        {/* STAGE 5: OVERHEAD CUTAWAY 2-SLIDE OVERVIEW CAROUSEL */}
        <div
          ref={overheadUiRef}
          className="cp-fly-layer absolute inset-0 z-[16] flex flex-col items-center justify-center px-5 text-center"
          style={{ opacity: 0, visibility: 'hidden', pointerEvents: 'none' }}
        >
          {/* Slide 1: OUTWORK BACKLOGS. */}
          <div
            ref={slide1ScaleRef}
            className={`absolute inset-x-4 flex flex-col items-center transition-opacity duration-300 ${
              overviewSlide === 0 ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
            }`}
          >
            <span className="mb-3 inline-flex items-center gap-2 rounded-full border border-[#e8b48a]/35 bg-[#150b04]/85 px-3.5 py-1 font-mono text-[11px] uppercase tracking-[0.18em] text-[#e8b48a]">
              <ShieldAlert className="h-3.5 w-3.5" />
              {cityConfig.name} · {wardsCount || 8} Instrumented Wards
            </span>
            <h2 className="font-display text-4xl font-extrabold uppercase leading-[0.94] text-white drop-shadow-[0_6px_30px_rgba(0,0,0,0.65)] sm:text-6xl lg:text-[84px]">
              OUTWORK
              <br />
              <span className="text-[#e8b48a]">BACKLOGS.</span>
            </h2>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <Link
                href="/report"
                className="rounded-full border border-white/75 bg-[#150b04]/80 px-7 py-3 text-sm font-semibold text-white transition hover:bg-white hover:text-[#150b04]"
              >
                Start Citizen Report
              </Link>
            </div>
          </div>

          {/* Slide 2: COMMAND EVERY WARD -> LIVE MAP CTA */}
          <div
            className={`absolute inset-x-4 flex flex-col items-center transition-opacity duration-300 ${
              overviewSlide === 1 ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
            }`}
          >
            <p className="text-base font-medium leading-tight text-white/90 sm:text-2xl">
              See every pothole &amp; contractor SLA
              <br />
              before crews even dispatch.
            </p>
            <h2 className="mt-3 font-display text-3xl font-extrabold uppercase leading-none text-white drop-shadow-[0_6px_28px_rgba(0,0,0,0.7)] sm:text-5xl lg:text-[64px]">
              COMMAND EVERY WARD
            </h2>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <a
                href="#live-map"
                className="inline-flex items-center gap-2 rounded-full bg-[#e8b48a] px-7 py-3 text-sm font-semibold text-[#2a1406] shadow-[0_12px_30px_rgba(192,107,53,0.45)] transition hover:brightness-105"
              >
                Explore {cityConfig.authority} Live Map
                <ArrowDown className="h-4 w-4" />
              </a>
              <Link
                href="/dashboard"
                className="rounded-full border border-[#e8b48a]/55 bg-[#150b04]/85 px-6 py-3 text-sm font-semibold text-white transition hover:border-[#e8b48a]"
              >
                Contractor Ledger
              </Link>
            </div>
          </div>

          {/* Left / Right Overview Carousel Arrows */}
          <button
            type="button"
            aria-label="Previous overview slide"
            onClick={() => setManualSlide(0)}
            className="absolute top-1/2 left-4 hidden h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-white/55 bg-[#140a04]/75 text-white transition hover:border-[#e8b48a] hover:text-[#e8b48a] sm:flex sm:left-7"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            aria-label="Next overview slide"
            onClick={() => setManualSlide(1)}
            className="absolute top-1/2 right-4 hidden h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-white/55 bg-[#140a04]/75 text-white transition hover:border-[#e8b48a] hover:text-[#e8b48a] sm:flex sm:right-7"
          >
            <ChevronRight className="h-5 w-5" />
          </button>

          {/* Bottom Two Bar Dots */}
          <div className="absolute bottom-24 left-1/2 flex -translate-x-1/2 items-center gap-2 md:bottom-9">
            {([0, 1] as const).map((idx) => (
              <button
                key={idx}
                type="button"
                aria-label={`Show overview slide ${idx + 1}`}
                onClick={() => setManualSlide(idx)}
                className={`h-[3px] cursor-pointer rounded-full transition-all duration-300 ${
                  overviewSlide === idx ? 'w-8 bg-white' : 'w-3 bg-white/40 hover:bg-white/70'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Corner Action Dot advancing camera beat smoothly */}
        <button
          type="button"
          onClick={() => {
            const nextTargets = [4.3, 6.25, 8.95, 0];
            jumpToReel(nextTargets[activeStageDot]);
          }}
          aria-label="Advance flythrough camera beat"
          title="Advance flythrough camera beat"
          className="absolute right-6 bottom-24 z-30 hidden h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-[#e8b48a] text-[10px] font-bold text-[#2a1406] shadow-[0_8px_22px_rgba(0,0,0,0.5)] transition hover:scale-110 md:bottom-7 md:flex"
        >
          0{activeStageDot + 1}
        </button>
      </div>
    </section>
  );
}
