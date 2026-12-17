'use client';

import { useEffect, useRef, useState } from 'react';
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
    enterAt: 5.9,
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
    enterAt: 6.1,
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
    enterAt: 6.3,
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
  const [reelTime, setReelTime] = useState(0); // T spans 0 -> 9.8 across scroll
  const [overviewSlide, setOverviewSlide] = useState<0 | 1>(0);
  const [manualSlide, setManualSlide] = useState<0 | 1 | null>(null);

  const cityConfig = getCityConfig(activeCity);
  const summary = analytics?.summary;

  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      setReelTime(8.9);
      return;
    }

    let current = 0;
    let target = 0;
    let lastTs = performance.now();
    let rafId = 0;

    const computeTarget = () => {
      const el = trackRef.current;
      if (!el) return 0;
      const rect = el.getBoundingClientRect();
      const scrollable = Math.max(1, el.offsetHeight - window.innerHeight);
      const scrolled = clamp(-rect.top / scrollable);
      return scrolled * 9.8;
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      target = computeTarget();
      const factor = 1 - Math.exp(-dt * 7.2);
      current += (target - current) * factor;
      if (Math.abs(target - current) < 0.008) {
        current = target;
      }
      setReelTime(current);
      if (Math.abs(target - current) >= 0.008) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = 0;
      }
    };

    const kick = () => {
      target = computeTarget();
      if (!rafId) {
        lastTs = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };

    target = computeTarget();
    current = target;
    setReelTime(current);

    window.addEventListener('scroll', kick, { passive: true });
    window.addEventListener('resize', kick);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', kick);
      window.removeEventListener('resize', kick);
    };
  }, []);

  // Derive slide 1 -> slide 2 automatically above T=8.85 unless user toggled arrows
  const autoSlide: 0 | 1 = reelTime >= 8.85 ? 1 : 0;
  const activeSlide = manualSlide !== null && reelTime >= 7.7 ? manualSlide : autoSlide;

  useEffect(() => {
    setOverviewSlide(activeSlide);
  }, [activeSlide]);

  const jumpToReel = (tTarget: number) => {
    const el = trackRef.current;
    if (!el) return;
    const top = el.offsetTop;
    const scrollable = Math.max(1, el.offsetHeight - window.innerHeight);
    const destY = top + (tTarget / 9.8) * scrollable;
    window.scrollTo({ top: destY, behavior: 'smooth' });
  };

  // --- Stage Computations (T in 0..9.8) ---
  const heroExit = smoothstep(0.65, 1.35, reelTime);
  const corridorProgress = clamp(reelTime / 4.3);
  const turn = smoothstep(2.7, 4.35, reelTime);
  const wallIn = smoothstep(3.25, 4.1, reelTime);
  const wallOut = smoothstep(5.9, 6.45, reelTime);
  const wallAlpha = wallIn * (1 - wallOut);

  const zoneIn = smoothstep(3.85, 4.3, reelTime);
  const zoneOut = smoothstep(5.85, 6.3, reelTime);
  const zoneAlpha = zoneIn * (1 - zoneOut);

  const fanExit = smoothstep(7.35, 7.95, reelTime);
  const overheadReveal = smoothstep(7.55, 8.35, reelTime);

  // Camera zoom + pan on corridor & crane out on overhead cutaway
  const corridorScale = 1 + corridorProgress * 1.15 + turn * 0.18;
  const corridorPanX = -turn * 14; // % rightward view shift
  const overheadScale = 1.48 - overheadReveal * 0.48;

  // Hanging Signs A & B perspective curve
  const signAq = (reelTime - 0.15) / 1.9;
  const signAs = signAq >= 0 && signAq < 0.94 ? 1 / Math.max(0.08, 1 - signAq) : 0;
  const signAAlpha =
    signAq < 0.08
      ? smoothstep(0, 0.08, signAq)
      : signAs > 4.2
        ? 1 - smoothstep(4.2, 6.8, signAs)
        : 1;

  const signBq = (reelTime - 1.5) / 2.2;
  const signBs = signBq >= 0 && signBq < 0.94 ? 1 / Math.max(0.08, 1 - signBq) : 0;
  const signBAlpha =
    signBq < 0.1
      ? smoothstep(0, 0.1, signBq)
      : signBs > 4.2
        ? 1 - smoothstep(4.2, 6.8, signBs)
        : 1;

  const activeStageDot =
    reelTime < 3.2 ? 0 : reelTime < 5.9 ? 1 : reelTime < 7.6 ? 2 : 3;

  return (
    <section
      ref={trackRef}
      id="flythrough-track"
      aria-label="CivicPulse Urban Flythrough Experience"
      className="relative bg-[#150b04]"
      style={{ height: '420vh' }}
    >
      <div className="sticky top-0 h-[100dvh] w-full overflow-hidden bg-[#150b04]">
        {/* BACKGROUND PLANE A: Symmetrical Copper Street Corridor (zoom + turn pan) */}
        <div
          className="pointer-events-none absolute inset-0 overflow-hidden"
          style={{ opacity: 1 - overheadReveal }}
        >
          <img
            src="/images/city-corridor-flythrough.jpg"
            alt="Urban smart-city corridor illuminated with warm copper lighting"
            className="h-full w-full object-cover object-center will-change-transform"
            style={{
              transform: `translate3d(${corridorPanX.toFixed(2)}%, 0, 0) scale(${corridorScale.toFixed(3)})`,
              filter: `brightness(${(1 - turn * 0.25).toFixed(2)}) contrast(1.06)`,
            }}
          />

          {/* Inspection Bay Texture Reveal during Mid-Corridor Hold (T=3.4..7.7) */}
          <div
            className="absolute inset-0 transition-opacity duration-300"
            style={{
              opacity: turn * (1 - overheadReveal) * 0.42,
              background:
                'radial-gradient(60% 55% at 50% 45%, rgba(192, 107, 53, 0.25) 0%, rgba(21, 11, 4, 0.92) 78%)',
            }}
          />
        </div>

        {/* BACKGROUND PLANE B: Overhead Orthographic Cutaway Diorama */}
        <div
          className="pointer-events-none absolute inset-0 overflow-hidden bg-[#150b04]"
          style={{ opacity: overheadReveal }}
        >
          <img
            src="/images/city-overhead-cutaway.jpg"
            alt="Overhead architectural cutaway view of an instrumented city transit plaza"
            className="h-full w-full object-cover object-center will-change-transform"
            style={{
              transform: `scale(${overheadScale.toFixed(3)})`,
            }}
          />
        </div>

        {/* Dual Architectural Dark-Copper Vignettes */}
        <div className="cp-vignette pointer-events-none absolute inset-0 z-[2]" aria-hidden="true" />

        {/* STAGE 2: PERSPECTIVE CORRIDOR HANGING SIGNS */}
        {signAs > 0 && signAAlpha > 0.01 && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-[45%] left-1/2 z-[4] text-center will-change-transform"
            style={{
              opacity: clamp(signAAlpha),
              transform: `translate3d(-50%, -${(signAq * 140).toFixed(1)}px, 0) scale(${Math.min(7, signAs).toFixed(3)})`,
              filter: `blur(${Math.max(0, (signAs - 2.6) * 1.4).toFixed(1)}px)`,
            }}
          >
            <div className="font-display text-3xl font-bold uppercase tracking-tight text-white drop-shadow-[0_10px_28px_rgba(0,0,0,0.65)] sm:text-4xl">
              CIVICPULSE
            </div>
            <div className="mt-1 font-display text-[11px] font-semibold uppercase tracking-[0.34em] text-[#e8b48a]/95">
              SMART CORRIDOR OS
            </div>
          </div>
        )}

        {signBs > 0 && signBAlpha > 0.01 && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-[46%] left-1/2 z-[4] text-center will-change-transform"
            style={{
              opacity: clamp(signBAlpha),
              transform: `translate3d(calc(-50% + ${(turn * 420).toFixed(1)}px), -${(signBq * 140).toFixed(1)}px, 0) scale(${Math.min(7, signBs).toFixed(3)})`,
              filter: `blur(${Math.max(0, (signBs - 2.6) * 1.4).toFixed(1)}px)`,
            }}
          >
            <div className="font-display text-2xl font-bold uppercase leading-[0.95] text-white drop-shadow-[0_10px_28px_rgba(0,0,0,0.65)] sm:text-3xl">
              EVERY WARD.
              <br />
              <span className="text-[#e8b48a]">EVERY FIX.</span>
            </div>
          </div>
        )}

        {/* STAGE 1: FIXED SKEWED HERO HEADLINE + CITY TENANT SELECTOR (T=0..1.35) */}
        <div
          className={`absolute inset-x-0 bottom-0 z-[10] px-5 pb-20 sm:px-10 md:pb-10 ${
            heroExit > 0.9 ? 'pointer-events-none' : ''
          }`}
          style={{
            opacity: clamp(1 - heroExit),
            transform: `translate3d(-${(heroExit * 220).toFixed(1)}px, ${(heroExit * 110).toFixed(1)}px, 0) scale(${(1 + heroExit * 0.65).toFixed(3)})`,
            filter: `blur(${(heroExit * 12).toFixed(1)}px)`,
            transformOrigin: '0 100%',
          }}
        >
          <div className="mx-auto flex max-w-[1440px] flex-col justify-between gap-6 md:flex-row md:items-end">
            <div className="max-w-2xl">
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
                        : 'border border-[#e8b48a]/30 bg-[#150b04]/70 text-white/85 backdrop-blur-md hover:border-[#e8b48a]/65 hover:text-white'
                    }`}
                  >
                    {c.name} · {c.authority}
                  </button>
                ))}
              </div>

              {/* Skewed 3-line Display Headline matching Gym Flythrough perspective angle */}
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
                  className="rounded-full border border-[#e8b48a]/55 bg-[#150b04]/65 px-5 py-3 text-sm font-medium text-white backdrop-blur-md transition hover:border-[#e8b48a] hover:bg-[#150b04]/85"
                >
                  Skip to {cityConfig.authority} Live Map
                </a>
              </div>
            </div>

            {/* Compact Ambient Telemetry Chip bottom-right */}
            <div className="copper-glass hidden max-w-xs space-y-2 p-4 text-xs sm:block">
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
            </div>
          </div>
        </div>

        {/* STAGE 3: ANGLED WALL SLOGAN + EXPANDABLE COPPER ZONE CARD */}
        {wallAlpha > 0.01 && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-[28%] right-[7%] z-[5] hidden text-left md:block will-change-transform"
            style={{
              opacity: clamp(wallAlpha),
              transform: `translate3d(-${(wallOut * 160).toFixed(1)}px, 0, 0) perspective(900px) rotateY(-10deg)`,
              filter: `blur(${((1 - wallIn) * 8 + wallOut * 10).toFixed(1)}px)`,
            }}
          >
            <p className="font-display text-5xl font-extrabold uppercase leading-[0.88] text-white/90 drop-shadow-[0_12px_36px_rgba(0,0,0,0.65)] lg:text-[74px]">
              ZERO
              <br />
              BLIND
              <br />
              <span className="text-[#e8b48a]">SPOTS.</span>
            </p>
          </div>
        )}

        {zoneAlpha > 0.01 && (
          <div
            className="cp-zone copper-glass absolute top-1/2 left-[6%] z-[12] w-[min(340px,88vw)] p-6 sm:left-[8%] will-change-transform"
            style={{
              opacity: clamp(zoneAlpha),
              transform: `translate3d(-${(zoneOut * 150).toFixed(1)}px, -50%, 0) scale(${(0.94 + zoneIn * 0.06).toFixed(3)}) perspective(1000px) rotateY(14deg)`,
              filter: `blur(${((1 - zoneIn) * 10 + zoneOut * 10).toFixed(1)}px)`,
            }}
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

            {/* Expanding CSS Grid Drawer inside Zone Card matching Gym Flythrough */}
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
        )}

        {/* STAGE 4: 3-CARD RECEDING Z-DEPTH FAN (T=5.8..7.95) */}
        {reelTime >= 5.75 && reelTime <= 8.15 && (
          <div
            className="absolute inset-0 z-[14] flex items-center justify-center px-4 sm:justify-end sm:pr-[8%]"
            style={{
              opacity: clamp(smoothstep(5.75, 6.25, reelTime) * (1 - fanExit)),
              transform: `translate3d(-${(fanExit * 180).toFixed(1)}px, ${(fanExit * 110).toFixed(1)}px, 0) scale(${(1 - fanExit * 0.42).toFixed(3)})`,
            }}
          >
            <div
              className="flex items-center justify-center"
              style={{ perspective: '1200px' }}
            >
              {PLAN_CARDS.map((card, idx) => {
                const cardIn = smoothstep(card.enterAt, card.enterAt + 0.55, reelTime);
                const liftScale = card.baseScale * (0.9 + cardIn * 0.1);
                return (
                  <article
                    key={card.id}
                    className={`cp-plan-card copper-glass relative flex w-[185px] shrink-0 flex-col p-3.5 sm:w-[240px] ${
                      idx < 2 ? '-mr-14 sm:-mr-4' : 'z-[2]'
                    } ${card.highlight ? 'cp-plan-lift border-[#e8b48a]/55' : ''}`}
                    style={{
                      opacity: clamp(cardIn),
                      transform: `perspective(1200px) rotateY(-16deg) translateY(${((1 - cardIn) * 32).toFixed(1)}px) scale(${liftScale.toFixed(3)})`,
                      filter: `blur(${((1 - cardIn) * 10).toFixed(1)}px)`,
                    }}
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
                );
              })}
            </div>
          </div>
        )}

        {/* STAGE 5: OVERHEAD CUTAWAY 2-SLIDE OVERVIEW CAROUSEL (T=7.6..9.8) */}
        {overheadReveal > 0.05 && (
          <div
            className="absolute inset-0 z-[16] flex flex-col items-center justify-center px-5 text-center"
            style={{ opacity: overheadReveal }}
          >
            {/* Slide 1: OUTWORK BACKLOGS. */}
            <div
              className={`absolute inset-x-4 flex flex-col items-center transition-all duration-500 ${
                overviewSlide === 0
                  ? 'pointer-events-auto opacity-100 blur-0'
                  : 'pointer-events-none scale-95 opacity-0 blur-sm'
              }`}
              style={{
                transform: `scale(${(1.22 - smoothstep(7.6, 8.2, reelTime) * 0.22).toFixed(3)})`,
              }}
            >
              <span className="mb-3 inline-flex items-center gap-2 rounded-full border border-[#e8b48a]/35 bg-[#150b04]/75 px-3.5 py-1 font-mono text-[11px] uppercase tracking-[0.18em] text-[#e8b48a]">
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
                  className="rounded-full border border-white/75 bg-[#150b04]/55 px-7 py-3 text-sm font-semibold text-white backdrop-blur-md transition hover:bg-white hover:text-[#150b04]"
                >
                  Start Citizen Report
                </Link>
              </div>
            </div>

            {/* Slide 2: SEE EVERY CITY WARD -> LIVE MAP CTA */}
            <div
              className={`absolute inset-x-4 flex flex-col items-center transition-all duration-500 ${
                overviewSlide === 1
                  ? 'pointer-events-auto opacity-100 blur-0'
                  : 'pointer-events-none scale-105 opacity-0 blur-sm'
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
                  className="rounded-full border border-[#e8b48a]/55 bg-[#150b04]/70 px-6 py-3 text-sm font-semibold text-white backdrop-blur-md transition hover:border-[#e8b48a]"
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
              className="absolute top-1/2 left-4 hidden h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-white/55 bg-[#140a04]/55 text-white backdrop-blur-md transition hover:border-[#e8b48a] hover:text-[#e8b48a] sm:flex sm:left-7"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              aria-label="Next overview slide"
              onClick={() => setManualSlide(1)}
              className="absolute top-1/2 right-4 hidden h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-white/55 bg-[#140a04]/55 text-white backdrop-blur-md transition hover:border-[#e8b48a] hover:text-[#e8b48a] sm:flex sm:right-7"
            >
              <ChevronRight className="h-5 w-5" />
            </button>

            {/* Bottom Two Bar Dots matching Gym Flythrough Overhead Carousel */}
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
        )}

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
