'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import gsap from 'gsap';
import { ArrowUpRight, Camera, CheckCircle2, Cpu, Pause, Play, Radar } from 'lucide-react';

interface StageSpec {
  id: string;
  step: string;
  title: string;
  subtitle: string;
  metricLabel: string;
  metricValue: string;
  detail: string;
  accent: string;
  ctaHref: string;
  ctaLabel: string;
  icon: typeof Camera;
}

const STAGES: StageSpec[] = [
  {
    id: 'capture',
    step: '01',
    title: 'Citizen Capture & Offline Guard',
    subtitle: 'Mobile auto-compression + IndexedDB queue',
    metricLabel: 'Capture latency',
    metricValue: '< 1.2s GPS + compressed upload',
    detail:
      'Citizens snap any street hazard and drop a pin. High-res mobile photos compress smoothly below 1.5 MB; if signal drops, IndexedDB saves the photo locally and auto-syncs online.',
    accent: '#64d2ff',
    ctaHref: '/report',
    ctaLabel: 'Open Reporter',
    icon: Camera,
  },
  {
    id: 'vision',
    step: '02',
    title: 'Vision AI & 64-Dim Duplicate Mesh',
    subtitle: 'Gemini 3.5 Flash Lite + vector cosine check',
    metricLabel: 'Duplicate match radius',
    metricValue: '350 m geospatial + 64-dim vector',
    detail:
      'Every photograph is triaged across 8 municipal classes, scored 0–100 for urgency, and matched against open nearby tickets so citizens upvote existing reports instead of duplicating crews.',
    accent: '#0a84ff',
    ctaHref: '/report',
    ctaLabel: 'Test AI Triage',
    icon: Cpu,
  },
  {
    id: 'gis',
    step: '03',
    title: 'DBSCAN Ward Routing & SLA',
    subtitle: 'Spatial clustering + instant engineer dispatch',
    metricLabel: 'Hotspot clustering',
    metricValue: '750 m radius · 8 BBMP wards',
    detail:
      'Reports aggregate live onto dark Bengaluru cartography. High-density hazard pockets auto-surface as DBSCAN hotspots so authorities dispatch engineers with 6h–48h SLA clocks.',
    accent: '#ff9f0a',
    ctaHref: '/dashboard',
    ctaLabel: 'Open Authority Hub',
    icon: Radar,
  },
  {
    id: 'verify',
    step: '04',
    title: 'After-Photo ROI & Citizen Sign-Off',
    subtitle: 'Recycled-photo fraud block + Web Push alert',
    metricLabel: 'Accountability gate',
    metricValue: 'Before / After delta + citizen OK',
    detail:
      'Field engineers upload post-repair proof. The AI verifier detects unchanged/recycled uploads and pushes a live alert inviting the citizen to confirm or reopen the ticket.',
    accent: '#30d158',
    ctaHref: '/reports/rep-1009',
    ctaLabel: 'Inspect Proof Slider',
    icon: CheckCircle2,
  },
];

export function LiveLoopMotion() {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const packetRef = useRef<SVGPathElement | null>(null);
  const detailRef = useRef<HTMLDivElement | null>(null);

  const [activeIdx, setActiveIdx] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = gsap.context(() => {
      if (packetRef.current) {
        gsap.to(packetRef.current, {
          strokeDashoffset: -180,
          duration: 2.8,
          repeat: -1,
          ease: 'none',
        });
      }
    }, wrapRef);
    return () => ctx.revert();
  }, []);

  useEffect(() => {
    if (paused) return;
    const timer = setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % STAGES.length);
    }, 4500);
    return () => clearInterval(timer);
  }, [paused]);

  useEffect(() => {
    if (!detailRef.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    gsap.fromTo(
      detailRef.current,
      { y: 10, opacity: 0.35 },
      { y: 0, opacity: 1, duration: 0.42, ease: 'power3.out' }
    );
  }, [activeIdx]);

  const current = STAGES[activeIdx];
  const Icon = current.icon;

  return (
    <div
      ref={wrapRef}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="vg-panel relative overflow-hidden p-5 sm:p-7"
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-2 font-mono text-xs font-semibold text-teal-800">
            <span className="radar-dot h-2 w-2 rounded-full bg-emerald-600" />
            Interactive Closed-Loop Pipeline
          </span>
          <p className="mt-1 text-xs text-slate-600">
            Click any stage to inspect live data flow from citizen camera to verified sign-off.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setPaused((p) => !p)}
          className="vg-btn-glass min-h-8 px-3 text-xs"
          aria-label={paused ? 'Resume pipeline cycle' : 'Pause pipeline cycle'}
        >
          {paused ? (
            <>
              <Play className="h-3 w-3 text-[#64d2ff]" />
              Resume
            </>
          ) : (
            <>
              <Pause className="h-3 w-3 text-[#64d2ff]" />
              Auto-cycling
            </>
          )}
        </button>
      </div>

      {/* Node Selector + Animated Optical Conduit */}
      <div className="relative">
        <svg
          aria-hidden="true"
          viewBox="0 0 1000 24"
          preserveAspectRatio="none"
          className="pointer-events-none absolute top-7 left-0 hidden h-6 w-full lg:block"
        >
          <path
            d="M 110 12 L 890 12"
            stroke="rgba(255,255,255,0.14)"
            strokeWidth="2"
            fill="none"
          />
          <path
            ref={packetRef}
            d="M 110 12 L 890 12"
            stroke="url(#conduitGrad)"
            strokeWidth="2.5"
            strokeDasharray="36 144"
            strokeLinecap="round"
            fill="none"
          />
          <defs>
            <linearGradient id="conduitGrad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#64d2ff" stopOpacity="0" />
              <stop offset="50%" stopColor="#64d2ff" stopOpacity="1" />
              <stop offset="100%" stopColor="#30d158" stopOpacity="0.9" />
            </linearGradient>
          </defs>
        </svg>

        <div className="relative z-10 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {STAGES.map((stage, idx) => {
            const NodeIcon = stage.icon;
            const isActive = idx === activeIdx;
            return (
              <button
                key={stage.id}
                type="button"
                onClick={() => {
                  setActiveIdx(idx);
                  setPaused(true);
                }}
                className={`group relative flex cursor-pointer items-start gap-3 rounded-[20px] border p-4 text-left transition duration-300 ${
                  isActive
                    ? 'border-[#0b2b26]/35 bg-[#0b2b26] text-white shadow-[0_14px_32px_rgba(11,43,38,0.22)]'
                    : 'border-slate-900/10 bg-slate-50 text-slate-900 hover:border-slate-900/20 hover:bg-white'
                }`}
              >
                <span
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-slate-900/10 transition-transform duration-300 group-hover:scale-105"
                  style={{
                    backgroundColor: isActive ? `${stage.accent}28` : 'rgba(15,23,42,0.05)',
                    boxShadow: isActive ? `0 0 22px ${stage.accent}44` : 'none',
                  }}
                >
                  <NodeIcon className="h-4 w-4" style={{ color: stage.accent }} />
                </span>
                <div className="min-w-0">
                  <span className="font-mono text-[10px]" style={{ color: stage.accent }}>
                    STAGE {stage.step}
                  </span>
                  <p className={`mt-0.5 text-sm font-semibold ${isActive ? 'text-white' : 'text-slate-900'}`}>{stage.title}</p>
                  <p className={`mt-0.5 text-[11px] line-clamp-1 ${isActive ? 'text-emerald-100/75' : 'text-slate-600'}`}>{stage.subtitle}</p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Stage Detail Readout */}
      <div
        ref={detailRef}
        className="oled-screen mt-5 flex flex-col justify-between gap-4 p-5 lg:flex-row lg:items-center"
      >
        <div className="flex items-start gap-3.5">
          <div
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/18"
            style={{ backgroundColor: `${current.accent}22` }}
          >
            <Icon className="h-5 w-5" style={{ color: current.accent }} />
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h3 className="font-display text-base font-semibold text-white">{current.title}</h3>
              <span
                className="rounded-full border border-white/15 px-2.5 py-0.5 font-mono text-[11px]"
                style={{ color: current.accent, backgroundColor: `${current.accent}18` }}
              >
                {current.metricValue}
              </span>
            </div>
            <p className="max-w-3xl text-xs leading-relaxed text-slate-300">{current.detail}</p>
          </div>
        </div>

        <Link href={current.ctaHref} className="vg-btn-primary shrink-0 min-h-10 px-4 text-xs">
          {current.ctaLabel}
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  );
}
