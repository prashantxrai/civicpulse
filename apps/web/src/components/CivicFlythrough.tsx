'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowDownRight,
  ArrowUpRight,
  Box,
  CheckCircle2,
  Compass,
  Droplets,
  Eye,
  MapPin,
  ShieldAlert,
} from 'lucide-react';
import { SubsurfaceBlueprintHero } from '@/components/CyanotypeBlueprint';
import type { AnalyticsPayload, CivicReport } from '@/lib/api';
import { CITIES, type CityId } from '@/lib/cities';

interface CivicFlythroughProps {
  activeCity: CityId;
  onSelectCity: (city: CityId) => void;
  analytics: AnalyticsPayload | null;
  wardsCount: number;
  reports?: CivicReport[];
}

export function CivicFlythrough({
  activeCity,
  onSelectCity,
  analytics,
  wardsCount,
  reports = [],
}: CivicFlythroughProps) {
  const [twinMode, setTwinMode] = useState<'twin' | 'ar' | 'cad'>('twin');

  const cityCfg = CITIES.find((c) => c.id === activeCity) || CITIES[0];
  const openCount = analytics?.summary?.open_reports ?? 0;
  const urgentCount = analytics?.summary?.urgent_open ?? 0;
  const resolutionRate = analytics?.summary?.resolution_rate_pct ?? 44;
  const escrowInr = analytics?.roi?.frozen_payouts_inr ?? 0;

  const topUrgent =
    reports.find((r) => r.status !== 'verified_resolved' && (r.is_urgent || r.severity === 'critical')) ||
    reports[0];
  const topResolved =
    reports.find((r) => r.status === 'verified_resolved') ||
    reports[reports.length - 1];

  return (
    <section
      aria-label="CivicPulse Spatial Digital Twin Hero"
      className="mx-auto max-w-[1440px] px-4 pt-20 pb-6 sm:px-6 lg:px-8 lg:pt-28"
    >
      <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12 lg:gap-8">
        {/* LEFT COLUMN: #04 Hardware Controls + #10 Editorial + #08 Spruce Telemetry */}
        <div className="space-y-5 lg:col-span-5">
          {/* Hardware Mode Track: City Selector */}
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-900/12 bg-white px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#0b2b26] shadow-xs">
              <MapPin className="h-3 w-3 text-[#ff4f00]" />
              {wardsCount > 0 ? `${wardsCount} Wards` : 'Multi-City Grid'}
            </span>

            <div className="ios-seg-track inline-flex flex-wrap items-center gap-0.5">
              {CITIES.map((city) => {
                const selected = activeCity === city.id;
                return (
                  <button
                    key={city.id}
                    type="button"
                    onClick={() => onSelectCity(city.id)}
                    className={`cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition ${
                      selected
                        ? 'ios-seg-active'
                        : 'text-slate-600 hover:text-slate-950'
                    }`}
                  >
                    {city.name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Crisp Architectural Headline */}
          <div className="space-y-3">
            <h1 className="font-display text-4xl font-bold uppercase leading-[0.95] tracking-tight text-slate-950 sm:text-5xl xl:text-[3.5rem]">
              Every Street Seen.{' '}
              <span className="block text-[#0b2b26]">
                Every Fix <span className="text-[#ff4f00]">Verified.</span>
              </span>
            </h1>
            <p className="max-w-lg text-[15px] leading-relaxed text-slate-600">
              AI street-hazard triage, stormwater hydrology mapping, and 180-day contractor escrow
              enforcement across <strong className="text-slate-900">{cityCfg.name} ({cityCfg.authority})</strong>.
            </p>
          </div>

          {/* #04 Tactile Safety-Orange Keycap CTA + Brushed Alloy Secondary CTA */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link href="/report" className="vg-btn-primary min-h-11 px-6 text-sm">
              Report Civic Hazard
              <ArrowUpRight className="h-4 w-4" />
            </Link>
            <a href="#live-map" className="vg-btn-glass min-h-11 px-5 text-sm font-semibold">
              Explore Live Map
              <ArrowDownRight className="h-4 w-4 text-[#0b2b26]" />
            </a>
          </div>

          {/* #08 Deep Botanical Spruce Hydrology & SLA Readout Card */}
          <div className="spruce-deck p-4 sm:p-5">
            <div className="flex items-center justify-between border-b border-white/12 pb-3">
              <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.16em] text-[#22d3ee]">
                <Droplets className="h-3.5 w-3.5 text-[#22d3ee]" />
                {cityCfg.authority} Hydrology &amp; SLA Matrix
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
                <span className="radar-dot h-1.5 w-1.5 rounded-full bg-emerald-400" />
                LIVE SYNC
              </span>
            </div>

            <div className="mt-3.5 grid grid-cols-3 gap-2.5">
              <div className="oled-screen p-2.5">
                <p className="font-mono text-[10px] text-slate-400">OPEN</p>
                <p className="mt-0.5 font-mono text-xl font-bold text-white">{openCount}</p>
                <p className="font-mono text-[10px] text-[#22d3ee]">Active queue</p>
              </div>
              <div className="oled-screen p-2.5">
                <p className="font-mono text-[10px] text-slate-400">CRITICAL</p>
                <p className="mt-0.5 font-mono text-xl font-bold text-[#ff6b2b]">{urgentCount}</p>
                <p className="font-mono text-[10px] text-rose-300">Priority &lt;12h</p>
              </div>
              <div className="oled-screen p-2.5">
                <p className="font-mono text-[10px] text-slate-400">VERIFIED</p>
                <p className="mt-0.5 font-mono text-xl font-bold text-emerald-400">{resolutionRate}%</p>
                <p className="font-mono text-[10px] text-emerald-200/80">
                  ₹{Math.round(escrowInr / 1000)}k hold
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: #10 Isometric Urban Digital Twin + #06 Spatial AR + #04 Console Bezel */}
        <div className="vg-panel relative overflow-hidden p-3 sm:p-4 lg:col-span-7">
          {/* Top #04 Hardware Instrument Strip */}
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-[#ff4f00]" />
              <span className="font-mono text-[11px] font-semibold text-slate-700">
                CP-TWIN // {cityCfg.name.toUpperCase()} SECTOR
              </span>
            </div>

            <div className="ios-seg-track flex flex-wrap items-center gap-0.5">
              <button
                type="button"
                onClick={() => setTwinMode('twin')}
                className={`inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition sm:gap-1.5 sm:px-3 ${
                  twinMode === 'twin' ? 'ios-seg-active' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Box className="h-3 w-3 text-[#ff4f00]" />
                3D Twin
              </button>
              <button
                type="button"
                onClick={() => setTwinMode('ar')}
                className={`inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition sm:gap-1.5 sm:px-3 ${
                  twinMode === 'ar' ? 'ios-seg-active' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Eye className="h-3 w-3 text-[#06b6d4]" />
                Spatial AR
              </button>
              <button
                type="button"
                onClick={() => setTwinMode('cad')}
                className={`inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition sm:gap-1.5 sm:px-3 ${
                  twinMode === 'cad' ? 'ios-seg-active' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Compass className="h-3 w-3 text-[#0a2e5c]" />
                CAD Blueprint
              </button>
            </div>
          </div>

          {/* Interactive Stage */}
          <div className="relative h-[330px] overflow-hidden rounded-2xl border border-slate-900/10 bg-[#eef3f1] sm:h-[440px]">
            {twinMode === 'twin' ? (
              <>
                {/* Concept 10 + 08: Daylight Isometric Digital Twin Neighborhood SVG */}
                <svg
                  viewBox="0 0 800 480"
                  className="h-full w-full select-none"
                  role="img"
                  aria-label={`Interactive 3D Isometric Digital Twin of ${cityCfg.name}`}
                >
                  <defs>
                    <linearGradient id="twinSky" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#f6faf8" />
                      <stop offset="100%" stopColor="#e5efec" />
                    </linearGradient>
                    <linearGradient id="hydroGlow" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="#06b6d4" stopOpacity="0.2" />
                      <stop offset="50%" stopColor="#06b6d4" stopOpacity="0.95" />
                      <stop offset="100%" stopColor="#10b981" stopOpacity="0.8" />
                    </linearGradient>
                  </defs>

                  <rect width="800" height="480" fill="url(#twinSky)" />

                  {/* Isometric Base City Slab */}
                  <polygon points="400,60 730,240 400,420 70,240" fill="#dfe8e4" stroke="#cbd8d3" strokeWidth="2" />
                  <polygon points="70,240 400,420 400,444 70,264" fill="#c4d3cd" />
                  <polygon points="400,420 730,240 730,264 400,444" fill="#b3c4bd" />

                  {/* Arterial Roads Crossroad */}
                  <polygon points="220,158 265,134 585,310 540,334" fill="#334155" />
                  <polygon points="205,314 535,134 580,158 250,338" fill="#334155" />
                  {/* Center Rotary Intersection */}
                  <ellipse cx="400" cy="236" rx="46" ry="26" fill="#475569" stroke="#cbd5e1" strokeWidth="2" />
                  <ellipse cx="400" cy="236" rx="22" ry="12" fill="#e2e8f0" />

                  {/* Concept 08 Stormwater Hydrology Flow Channels */}
                  <path
                    d="M 180 296 L 400 176 L 620 296"
                    fill="none"
                    stroke="url(#hydroGlow)"
                    strokeWidth="4"
                    strokeDasharray="10 6"
                  />
                  <path
                    d="M 240 164 L 400 250 L 560 164"
                    fill="none"
                    stroke="#06b6d4"
                    strokeWidth="2.5"
                    strokeOpacity="0.65"
                    strokeDasharray="6 6"
                  />

                  {/* Quadrant 1 Isometric Buildings (Top Left) */}
                  <g>
                    <polygon points="270,118 320,90 370,118 320,146" fill="#ffffff" stroke="#cbd5e1" />
                    <polygon points="270,118 320,146 320,184 270,156" fill="#e2e8f0" />
                    <polygon points="320,146 370,118 370,156 320,184" fill="#cbd5e1" />

                    <polygon points="355,95 405,68 455,95 405,122" fill="#ffffff" stroke="#cbd5e1" />
                    <polygon points="355,95 405,122 405,168 355,141" fill="#e8eef2" />
                    <polygon points="405,122 455,95 455,141 405,168" fill="#d0dae2" />
                  </g>

                  {/* Quadrant 2 Isometric Buildings (Top Right - Municipal Complex) */}
                  <g>
                    <polygon points="465,126 525,94 585,126 525,158" fill="#ffffff" stroke="#cbd5e1" />
                    <polygon points="465,126 525,158 525,202 465,170" fill="#0b2b26" opacity="0.9" />
                    <polygon points="525,158 585,126 585,170 525,202" fill="#134e4a" opacity="0.9" />
                    {/* Solar Roof Panel */}
                    <polygon points="495,124 525,108 555,124 525,140" fill="#0ea5e9" opacity="0.8" />
                  </g>

                  {/* Quadrant 3 Isometric Buildings (Bottom Left) */}
                  <g>
                    <polygon points="150,214 205,184 260,214 205,244" fill="#ffffff" stroke="#cbd5e1" />
                    <polygon points="150,214 205,244 205,286 150,256" fill="#e2e8f0" />
                    <polygon points="205,244 260,214 260,256 205,286" fill="#cbd5e1" />

                    <polygon points="270,296 330,264 390,296 330,328" fill="#fff7ed" stroke="#fed7aa" />
                    <polygon points="270,296 330,328 330,368 270,336" fill="#f1f5f9" />
                    <polygon points="330,328 390,296 390,336 330,368" fill="#dbe3ec" />
                  </g>

                  {/* Quadrant 4 Isometric Buildings (Bottom Right) */}
                  <g>
                    <polygon points="440,300 495,270 550,300 495,330" fill="#ffffff" stroke="#cbd5e1" />
                    <polygon points="440,300 495,330 495,368 440,338" fill="#e2e8f0" />
                    <polygon points="495,330 550,300 550,338 495,368" fill="#cbd5e1" />

                    <polygon points="560,234 620,202 680,234 620,266" fill="#ffffff" stroke="#cbd5e1" />
                    <polygon points="560,234 620,266 620,298 560,266" fill="#e2e8f0" />
                    <polygon points="620,266 680,234 680,266 620,298" fill="#cbd5e1" />
                  </g>

                  {/* Green Canopy Trees */}
                  {[
                    [235, 198],
                    [292, 165],
                    [448, 174],
                    [528, 250],
                    [378, 362],
                    [198, 278],
                  ].map(([cx, cy], idx) => (
                    <g key={idx}>
                      <ellipse cx={cx} cy={cy + 8} rx="12" ry="6" fill="#94a3b8" opacity="0.3" />
                      <circle cx={cx} cy={cy} r="13" fill="#10b981" />
                      <circle cx={cx - 4} cy={cy - 4} r="8" fill="#34d399" />
                    </g>
                  ))}

                  {/* Safety Orange Hazard Beacon at Intersection */}
                  <circle cx="386" cy="242" r="24" fill="#ff4f00" opacity="0.22" />
                  <circle cx="386" cy="242" r="10" fill="#ff4f00" stroke="#ffffff" strokeWidth="2.5" />

                  {/* Emerald Verified Culvert Repair Zone */}
                  <polygon
                    points="460,185 492,168 518,182 486,199"
                    fill="#10b981"
                    fillOpacity="0.45"
                    stroke="#059669"
                    strokeWidth="2"
                  />
                  <circle cx="488" cy="184" r="7" fill="#059669" stroke="#ffffff" strokeWidth="2" />
                </svg>

                {/* #06 Spatial AR Frosted Tooltips Pinned on Twin */}
                {topUrgent && (
                  <Link
                    href={`/reports/${topUrgent.id}`}
                    className="vg-panel-strong group absolute top-3 left-3 z-10 max-w-[196px] p-2.5 transition hover:-translate-y-0.5 hover:border-[#ff4f00]/50 sm:top-20 sm:left-8 sm:max-w-[230px] sm:p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold text-[#ff4f00]">
                        <ShieldAlert className="h-3 w-3" />
                        {topUrgent.ticket_code}
                      </span>
                      <span className="rounded bg-[#ff4f00] px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                        {topUrgent.urgency_score}/100
                      </span>
                    </div>
                    <p className="mt-1 truncate text-xs font-bold text-slate-900 group-hover:text-[#ff4f00]">
                      {topUrgent.title}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {topUrgent.ward_name} · Click to inspect →
                    </p>
                  </Link>
                )}

                {topResolved && (
                  <Link
                    href={`/reports/${topResolved.id}`}
                    className="vg-panel-strong group absolute right-3 bottom-14 z-10 max-w-[196px] p-2.5 transition hover:-translate-y-0.5 hover:border-emerald-500/50 sm:right-8 sm:bottom-20 sm:max-w-[230px] sm:p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold text-emerald-700">
                        <CheckCircle2 className="h-3 w-3" />
                        VERIFIED FIXED
                      </span>
                      <span className="font-mono text-[10px] font-semibold text-emerald-700">
                        180d Warranty
                      </span>
                    </div>
                    <p className="mt-1 truncate text-xs font-bold text-slate-900 group-hover:text-emerald-700">
                      {topResolved.title}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      Before/After AI Delta Ready →
                    </p>
                  </Link>
                )}
              </>
            ) : twinMode === 'cad' ? (
              <SubsurfaceBlueprintHero
                cityName={cityCfg.name}
                topUrgent={topUrgent}
                wardsCount={wardsCount}
              />
            ) : (
              <>
                {/* Concept 06: Spatial Street-Level AR Overlay over Urban Corridor */}
                <Image
                  src="/images/city-corridor-flythrough.jpg"
                  alt="Urban corridor street view with Spatial AR Vision AI overlays"
                  fill
                  priority
                  sizes="(max-width: 1024px) 100vw, 60vw"
                  className="object-cover object-center"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-slate-950/20 to-slate-950/35"
                />
                {/* Vision AI Optical Scan Sweep */}
                <div
                  aria-hidden="true"
                  className="scan-sweep-line pointer-events-none absolute inset-x-0 top-12 h-px bg-gradient-to-r from-transparent via-[#22d3ee] to-transparent shadow-[0_0_14px_#22d3ee]"
                />

                {/* Spatial Frosted AR Card Left */}
                {topUrgent && (
                  <Link
                    href={`/reports/${topUrgent.id}`}
                    className="spatial-glass absolute top-3 left-3 z-10 max-w-[225px] p-3 transition hover:border-[#22d3ee] sm:top-6 sm:left-4 sm:max-w-[240px] sm:p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] font-bold uppercase text-[#22d3ee]">
                        AI VISION · ACTIVE PIN
                      </span>
                      <span className="rounded-full bg-[#ff4f00] px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                        {topUrgent.urgency_score}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs font-bold text-white line-clamp-1">
                      {topUrgent.title}
                    </p>
                    <p className="mt-0.5 font-mono text-[10px] text-emerald-200/85">
                      {topUrgent.ticket_code} · {topUrgent.ward_name}
                    </p>
                  </Link>
                )}

                {/* Spatial AR Street Hazard Marker */}
                <div className="spatial-glass pointer-events-none absolute right-6 bottom-16 z-10 hidden px-3.5 py-2.5 text-xs sm:block">
                  <div className="flex items-center gap-2">
                    <span className="radar-dot h-2 w-2 rounded-full bg-emerald-400" />
                    <span className="font-mono text-[11px] font-semibold text-white">
                      Before/After AI Delta Verification Ready
                    </span>
                  </div>
                </div>
              </>
            )}

            {/* Bottom Centered Porcelain Floating Pill Dock */}
            <div className="vg-pill absolute inset-x-3 bottom-3 z-20 mx-auto flex w-fit max-w-[calc(100%-24px)] flex-wrap items-center justify-center gap-x-2.5 gap-y-1 px-3 py-1.5 text-[11px] font-medium text-slate-800 sm:inset-x-4 sm:gap-3 sm:px-4">
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span className="h-2 w-2 rounded-full bg-[#0b2b26]" />
                <strong>{resolutionRate}%</strong> Verified
                <span className="hidden sm:inline">Closure</span>
              </span>
              <span className="h-3 w-px bg-slate-900/15" />
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span className="h-2 w-2 rounded-full bg-[#ff4f00]" />
                <strong>{openCount}</strong> Active
                <span className="hidden sm:inline">Issues</span>
              </span>
              <span className="hidden h-3 w-px bg-slate-900/15 sm:inline-block" />
              <span className="hidden items-center gap-1.5 whitespace-nowrap sm:inline-flex">
                <span className="h-2 w-2 rounded-full bg-[#06b6d4]" />
                DBSCAN Geo-Fenced
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
