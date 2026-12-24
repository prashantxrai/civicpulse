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
import { mediaUrl, type AnalyticsPayload, type CivicReport } from '@/lib/api';
import { CITIES, type CityId } from '@/lib/cities';

interface CivicFlythroughProps {
  activeCity: CityId;
  onSelectCity: (city: CityId) => void;
  analytics: AnalyticsPayload | null;
  wardsCount: number;
  reports?: CivicReport[];
  loading?: boolean;
}

export function CivicFlythrough({
  activeCity,
  onSelectCity,
  analytics,
  wardsCount,
  reports = [],
  loading = false,
}: CivicFlythroughProps) {
  const [twinMode, setTwinMode] = useState<'twin' | 'ar' | 'cad'>('twin');

  const cityCfg = CITIES.find((c) => c.id === activeCity) || CITIES[0];
  const hasStats = analytics !== null && !loading;
  const openCount = analytics?.summary?.open_reports ?? 0;
  const urgentCount = analytics?.summary?.urgent_open ?? 0;
  const resolutionRate = analytics?.summary?.resolution_rate_pct ?? 0;
  const escrowInr = analytics?.roi?.frozen_payouts_inr ?? 0;

  const topUrgent =
    reports.find((r) => r.status !== 'verified_resolved' && (r.is_urgent || r.severity === 'critical')) ||
    reports.find((r) => r.status !== 'verified_resolved') ||
    null;
  const topResolved =
    reports.find((r) => r.status === 'verified_resolved' && r.id !== topUrgent?.id) ||
    null;

  const cityFallbackPhoto =
    activeCity === 'pune'
      ? '/uploads/seed/pothole_before.png'
      : activeCity === 'indore'
        ? '/uploads/seed/water_before.png'
        : '/uploads/seed/manhole_before.png';
  const arPhotoUrl = mediaUrl(topUrgent?.image_url) || cityFallbackPhoto;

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
            <div className="flex items-center justify-between gap-2 border-b border-white/12 pb-3">
              <div className="flex min-w-0 items-center gap-1.5 font-mono text-[9.5px] uppercase tracking-[0.11em] text-[#22d3ee] sm:text-[10px] sm:tracking-[0.15em]">
                <Droplets className="h-3.5 w-3.5 shrink-0 text-[#22d3ee]" />
                <span className="truncate">{cityCfg.authority} Hydrology &amp; SLA Matrix</span>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-emerald-400/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
                <span className="radar-dot h-1.5 w-1.5 rounded-full bg-emerald-400" />
                {loading ? 'SYNCING' : 'LIVE SYNC'}
              </span>
            </div>

            <div className="mt-3.5 grid grid-cols-3 gap-2 sm:gap-2.5">
              <div className="oled-screen min-w-0 p-2 sm:p-2.5">
                <p className="font-mono text-[10px] text-slate-400">OPEN</p>
                <p className="mt-0.5 font-mono text-xl font-bold text-white">
                  {hasStats ? openCount : '—'}
                </p>
                <p className="whitespace-nowrap font-mono text-[9.5px] text-[#22d3ee] sm:text-[10px]">
                  Active queue
                </p>
              </div>
              <div className="oled-screen min-w-0 p-2 sm:p-2.5">
                <p className="font-mono text-[10px] text-slate-400">CRITICAL</p>
                <p className="mt-0.5 font-mono text-xl font-bold text-[#ff6b2b]">
                  {hasStats ? urgentCount : '—'}
                </p>
                <p className="whitespace-nowrap font-mono text-[9.5px] text-rose-300 sm:text-[10px]">
                  Priority &lt;12h
                </p>
              </div>
              <div className="oled-screen min-w-0 p-2 sm:p-2.5">
                <p className="font-mono text-[10px] text-slate-400">VERIFIED</p>
                <p className="mt-0.5 font-mono text-xl font-bold text-emerald-400">
                  {hasStats ? `${resolutionRate}%` : '—'}
                </p>
                <p className="whitespace-nowrap font-mono text-[9.5px] text-emerald-200/80 sm:text-[10px]">
                  {hasStats ? `₹${Math.round(escrowInr / 1000)}k hold` : 'Escrow sync'}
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

          {/* Preload Spatial AR hazard photo so tab switch has zero grey flash */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={arPhotoUrl} alt="" aria-hidden="true" className="hidden" />

          {/* Interactive Stage */}
          <div className="relative flex flex-col overflow-hidden rounded-2xl border border-slate-900/10 bg-[#eef3f1] sm:h-[440px]">
            <div className="relative h-[235px] w-full overflow-hidden sm:h-full">
              {twinMode === 'twin' ? (
                <>
                  {/* Concept 10 + 08: Daylight Isometric Digital Twin Neighborhood SVG */}
                  <svg
                    viewBox="0 0 800 450"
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

                    <rect width="800" height="450" fill="url(#twinSky)" />

                    {/* Isometric Base City Slab */}
                    <polygon points="400,52 720,222 400,392 80,222" fill="#dfe8e4" stroke="#cbd8d3" strokeWidth="2" />
                    <polygon points="80,222 400,392 400,414 80,244" fill="#c4d3cd" />
                    <polygon points="400,392 720,222 720,244 400,414" fill="#b3c4bd" />

                    {/* Arterial Roads Crossroad */}
                    <polygon points="225,146 270,122 580,292 535,316" fill="#334155" />
                    <polygon points="210,296 530,122 575,146 255,320" fill="#334155" />
                    {/* Center Rotary Intersection */}
                    <ellipse cx="400" cy="218" rx="44" ry="24" fill="#475569" stroke="#cbd5e1" strokeWidth="2" />
                    <ellipse cx="400" cy="218" rx="20" ry="11" fill="#e2e8f0" />

                    {/* Concept 08 Stormwater Hydrology Flow Channels */}
                    <path
                      d="M 185 278 L 400 162 L 615 278"
                      fill="none"
                      stroke="url(#hydroGlow)"
                      strokeWidth="4"
                      strokeDasharray="10 6"
                    />
                    <path
                      d="M 245 150 L 400 232 L 555 150"
                      fill="none"
                      stroke="#06b6d4"
                      strokeWidth="2.5"
                      strokeOpacity="0.65"
                      strokeDasharray="6 6"
                    />

                    {/* Quadrant 1 Isometric Buildings (Top Left) */}
                    <g>
                      <polygon points="275,108 323,82 371,108 323,134" fill="#ffffff" stroke="#cbd5e1" />
                      <polygon points="275,108 323,134 323,170 275,144" fill="#e2e8f0" />
                      <polygon points="323,134 371,108 371,144 323,170" fill="#cbd5e1" />

                      <polygon points="355,86 403,60 451,86 403,112" fill="#ffffff" stroke="#cbd5e1" />
                      <polygon points="355,86 403,112 403,156 355,130" fill="#e8eef2" />
                      <polygon points="403,112 451,86 451,130 403,156" fill="#d0dae2" />
                    </g>

                    {/* Quadrant 2 Isometric Buildings (Top Right - Municipal Complex) */}
                    <g>
                      <polygon points="465,116 523,86 581,116 523,146" fill="#ffffff" stroke="#cbd5e1" />
                      <polygon points="465,116 523,146 523,188 465,158" fill="#0b2b26" opacity="0.9" />
                      <polygon points="523,146 581,116 581,158 523,188" fill="#134e4a" opacity="0.9" />
                      <polygon points="494,114 523,99 552,114 523,129" fill="#0ea5e9" opacity="0.82" />
                    </g>

                    {/* Quadrant 3 Isometric Buildings (Bottom Left) */}
                    <g>
                      <polygon points="155,198 208,170 261,198 208,226" fill="#ffffff" stroke="#cbd5e1" />
                      <polygon points="155,198 208,226 208,266 155,238" fill="#e2e8f0" />
                      <polygon points="208,226 261,198 261,238 208,266" fill="#cbd5e1" />

                      <polygon points="272,276 330,246 388,276 330,306" fill="#fff7ed" stroke="#fed7aa" />
                      <polygon points="272,276 330,306 330,344 272,314" fill="#f1f5f9" />
                      <polygon points="330,306 388,276 388,314 330,344" fill="#dbe3ec" />
                    </g>

                    {/* Quadrant 4 Isometric Buildings (Bottom Right) */}
                    <g>
                      <polygon points="440,280 493,252 546,280 493,308" fill="#ffffff" stroke="#cbd5e1" />
                      <polygon points="440,280 493,308 493,344 440,316" fill="#e2e8f0" />
                      <polygon points="493,308 546,280 546,316 493,344" fill="#cbd5e1" />

                      <polygon points="558,218 616,188 674,218 616,248" fill="#ffffff" stroke="#cbd5e1" />
                      <polygon points="558,218 616,248 616,280 558,250" fill="#e2e8f0" />
                      <polygon points="616,248 674,218 674,250 616,280" fill="#cbd5e1" />
                    </g>

                    {/* Green Canopy Trees */}
                    {[
                      [238, 184],
                      [294, 152],
                      [446, 162],
                      [524, 234],
                      [378, 340],
                      [200, 260],
                    ].map(([cx, cy], idx) => (
                      <g key={idx}>
                        <ellipse cx={cx} cy={cy + 8} rx="12" ry="6" fill="#94a3b8" opacity="0.3" />
                        <circle cx={cx} cy={cy} r="13" fill="#10b981" />
                        <circle cx={cx - 4} cy={cy - 4} r="8" fill="#34d399" />
                      </g>
                    ))}

                    {/* Safety Orange Hazard Beacon at Intersection */}
                    <circle cx="386" cy="224" r="24" fill="#ff4f00" opacity="0.22" />
                    <circle cx="386" cy="224" r="10" fill="#ff4f00" stroke="#ffffff" strokeWidth="2.5" />

                    {/* Emerald Verified Culvert Repair Zone */}
                    <polygon
                      points="460,172 492,155 518,169 486,186"
                      fill="#10b981"
                      fillOpacity="0.45"
                      stroke="#059669"
                      strokeWidth="2"
                    />
                    <circle cx="488" cy="171" r="7" fill="#059669" stroke="#ffffff" strokeWidth="2" />
                  </svg>

                  {/* Desktop/Tablet Floating AR Pins (Hidden on <640px so mobile diorama is 100% unobstructed) */}
                  {topUrgent && (
                    <Link
                      href={`/reports/${topUrgent.id}`}
                      className="vg-panel-strong group hidden sm:block sm:absolute sm:top-6 sm:left-6 sm:z-20 sm:max-w-[248px] sm:p-3 transition hover:-translate-y-0.5 hover:border-[#ff4f00]/50"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 whitespace-nowrap font-mono text-[10px] font-bold text-[#ff4f00]">
                          <ShieldAlert className="h-3 w-3 shrink-0" />
                          {topUrgent.ticket_code}
                        </span>
                        <span className="shrink-0 whitespace-nowrap rounded bg-[#ff4f00] px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                          {topUrgent.urgency_score}/100
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs font-bold leading-snug text-slate-900 group-hover:text-[#ff4f00]">
                        {topUrgent.title}
                      </p>
                      <p className="mt-0.5 whitespace-nowrap text-[11px] text-slate-500">
                        {topUrgent.ward_name} · Inspect →
                      </p>
                    </Link>
                  )}

                  {topResolved && (
                    <Link
                      href={`/reports/${topResolved.id}`}
                      className="vg-panel-strong group hidden sm:block sm:absolute sm:right-6 sm:bottom-16 sm:z-20 sm:max-w-[248px] sm:p-3 transition hover:-translate-y-0.5 hover:border-emerald-500/50"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 whitespace-nowrap font-mono text-[10px] font-bold text-emerald-700">
                          <CheckCircle2 className="h-3 w-3 shrink-0" />
                          VERIFIED
                        </span>
                        <span className="shrink-0 whitespace-nowrap font-mono text-[10px] font-semibold text-emerald-700">
                          180d Warranty
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs font-bold leading-snug text-slate-900 group-hover:text-emerald-700">
                        {topResolved.title}
                      </p>
                      <p className="mt-0.5 whitespace-nowrap text-[11px] text-slate-500">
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
                  {/* Concept 06: Live Street-Level Spatial AR Overlay on Daylight Hazard Photo */}
                  <Image
                    src={arPhotoUrl}
                    alt={
                      topUrgent
                        ? `Street hazard inspection for ${topUrgent.ticket_code}: ${topUrgent.title}`
                        : 'Street hazard inspection with Spatial AR Vision AI overlays'
                    }
                    fill
                    priority
                    sizes="(max-width: 1024px) 100vw, 60vw"
                    className="object-cover object-center"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/15 to-slate-950/35"
                  />

                  {/* Spatial AR Detection Bracket Reticle inside street scene (z-10, clears top card) */}
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 800 440"
                    className="pointer-events-none absolute inset-0 z-10 h-full w-full"
                  >
                    <g stroke="#22d3ee" strokeWidth="2.5" fill="none">
                      <path d="M355 185 L355 160 L382 160" />
                      <path d="M495 160 L522 160 L522 185" />
                      <path d="M355 290 L355 315 L382 315" />
                      <path d="M495 315 L522 315 L522 290" />
                    </g>
                    <circle cx="438" cy="238" r="20" fill="#ff4f00" fillOpacity="0.24" stroke="#ff4f00" strokeWidth="2" />
                    <circle cx="438" cy="238" r="5" fill="#ffffff" />
                    <rect x="355" y="136" width="166" height="20" rx="4" fill="rgba(11,32,29,0.88)" stroke="rgba(34,211,238,0.65)" />
                    <text x="438" y="150" textAnchor="middle" fill="#22d3ee" fontSize="10" fontFamily="monospace" fontWeight="bold">
                      AI VISION TARGET LOCK
                    </text>
                  </svg>

                  {/* Vision AI Optical Scan Sweep (z-[5] runs underneath z-20 frosted glass cards) */}
                  <div
                    aria-hidden="true"
                    className="scan-sweep-line pointer-events-none absolute inset-x-0 top-12 z-[5] h-px bg-gradient-to-r from-transparent via-[#22d3ee] to-transparent shadow-[0_0_14px_#22d3ee]"
                  />

                  {/* Spatial Frosted AR Card Left (Desktop/Tablet) */}
                  {topUrgent && (
                    <Link
                      href={`/reports/${topUrgent.id}`}
                      className="spatial-glass hidden sm:block sm:absolute sm:top-5 sm:left-5 sm:z-20 sm:max-w-[248px] bg-[#0b201d]/90 p-3.5 transition hover:border-[#22d3ee]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="whitespace-nowrap font-mono text-[10px] font-bold uppercase text-[#22d3ee]">
                          AI VISION · ACTIVE PIN
                        </span>
                        <span className="shrink-0 rounded-full bg-[#ff4f00] px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                          {topUrgent.urgency_score}
                        </span>
                      </div>
                      <p className="mt-1.5 line-clamp-2 text-xs font-bold leading-snug text-white">
                        {topUrgent.title}
                      </p>
                      <p className="mt-0.5 whitespace-nowrap font-mono text-[10px] text-emerald-200/85">
                        {topUrgent.ticket_code} · {topUrgent.ward_name}
                      </p>
                    </Link>
                  )}

                  {/* Spatial AR Street Hazard Marker (Always visible across viewports, clears top card on mobile) */}
                  <div className="spatial-glass pointer-events-none absolute top-3 right-3 z-20 bg-[#0b201d]/90 px-3 py-1.5 text-[10px] sm:top-auto sm:right-5 sm:bottom-16 sm:px-3.5 sm:py-2 sm:text-xs">
                    <div className="flex items-center gap-2 whitespace-nowrap">
                      <span className="radar-dot h-2 w-2 rounded-full bg-emerald-400" />
                      <span className="font-mono font-semibold text-white">
                        <span className="sm:hidden">AI Delta Live</span>
                        <span className="hidden sm:inline">Before/After AI Delta Verification Ready</span>
                      </span>
                    </div>
                  </div>
                </>
              )}

              {/* Desktop/Tablet Floating Bottom Porcelain Pill Dock */}
              <div className="vg-pill hidden sm:flex sm:absolute sm:inset-x-4 sm:bottom-3 sm:z-30 sm:mx-auto sm:w-fit sm:max-w-[calc(100%-32px)] items-center justify-center gap-3 px-4 py-1.5 text-[11px] font-medium text-slate-800">
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <span className="h-2 w-2 rounded-full bg-[#0b2b26]" />
                  <strong>{hasStats ? `${resolutionRate}%` : '—'}</strong> Verified Closure
                </span>
                <span className="h-3 w-px bg-slate-900/15" />
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <span className="h-2 w-2 rounded-full bg-[#ff4f00]" />
                  <strong>{hasStats ? openCount : '—'}</strong> Active Issues
                </span>
                <span className="h-3 w-px bg-slate-900/15" />
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <span className="h-2 w-2 rounded-full bg-[#06b6d4]" />
                  DBSCAN Geo-Fenced
                </span>
              </div>
            </div>

            {/* Mobile-Only Docked Ticket Strip + Telemetry Footer (0% image/SVG obstruction on 390px) */}
            <div className="space-y-2 border-t border-slate-900/10 bg-white/95 p-2.5 sm:hidden">
              {(topUrgent || topResolved) && (
                <div className={`grid gap-2 ${topUrgent && topResolved ? 'grid-cols-2' : 'grid-cols-1'}`}>
                  {topUrgent && (
                    <Link
                      href={`/reports/${topUrgent.id}`}
                      className="vg-cell block p-2.5 transition active:scale-[0.99]"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="truncate font-mono text-[10px] font-bold text-[#ff4f00]">
                          {topUrgent.ticket_code}
                        </span>
                        <span className="shrink-0 rounded bg-[#ff4f00] px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-white">
                          {topUrgent.urgency_score}
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-1 text-[11px] font-bold text-slate-900">
                        {topUrgent.title}
                      </p>
                      <p className="mt-0.5 truncate font-mono text-[9.5px] text-slate-500">
                        {topUrgent.ward_name}
                      </p>
                    </Link>
                  )}

                  {topResolved && (
                    <Link
                      href={`/reports/${topResolved.id}`}
                      className="vg-cell block border-emerald-500/30 p-2.5 transition active:scale-[0.99]"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="inline-flex items-center gap-1 whitespace-nowrap font-mono text-[10px] font-bold text-emerald-700">
                          <CheckCircle2 className="h-3 w-3 shrink-0" />
                          VERIFIED
                        </span>
                        <span className="shrink-0 font-mono text-[9.5px] font-semibold text-emerald-700">
                          180d
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-1 text-[11px] font-bold text-slate-900">
                        {topResolved.title}
                      </p>
                      <p className="mt-0.5 truncate font-mono text-[9.5px] text-slate-500">
                        Before/After AI Delta →
                      </p>
                    </Link>
                  )}
                </div>
              )}

              <div className="flex items-center justify-center gap-3 rounded-full border border-slate-900/10 bg-[#f4f7f6] px-3 py-1.5 text-[11px] font-medium text-slate-800">
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <span className="h-2 w-2 rounded-full bg-[#0b2b26]" />
                  <strong>{hasStats ? `${resolutionRate}%` : '—'}</strong> Verified
                </span>
                <span className="h-3 w-px bg-slate-900/15" />
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <span className="h-2 w-2 rounded-full bg-[#ff4f00]" />
                  <strong>{hasStats ? openCount : '—'}</strong> Active
                </span>
                <span className="h-3 w-px bg-slate-900/15" />
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <span className="h-2 w-2 rounded-full bg-[#06b6d4]" />
                  Geo-Fenced
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
