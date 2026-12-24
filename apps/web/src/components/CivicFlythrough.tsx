'use client';

import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowDownRight, ArrowUpRight, MapPin } from 'lucide-react';
import type { AnalyticsPayload } from '@/lib/api';
import { CITIES, type CityId } from '@/lib/cities';

interface CivicFlythroughProps {
  activeCity: CityId;
  onSelectCity: (city: CityId) => void;
  analytics: AnalyticsPayload | null;
  wardsCount: number;
}

export function CivicFlythrough({
  activeCity,
  onSelectCity,
  analytics,
  wardsCount,
}: CivicFlythroughProps) {
  const activeCityLabel = CITIES.find((c) => c.id === activeCity)?.name || 'Bengaluru';

  const resolutionRate = analytics?.summary?.resolution_rate_pct ?? 44;

  return (
    <section
      aria-label="CivicPulse Urban Corridor Hero"
      className="relative -mx-4 sm:-mx-6 -mt-6 flex min-h-[78dvh] max-h-[820px] items-end overflow-hidden border-b border-white/10 bg-[#05080f] lg:-mx-8"
    >
      {/* Atmospheric photographic backdrop with clean editorial vignette */}
      <Image
        src="/images/city-corridor-flythrough.jpg"
        alt="Night aerial corridor showcasing smart-city roadways and streetlighting infrastructure"
        fill
        priority
        quality={85}
        sizes="100vw"
        className="object-cover object-center opacity-55"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-[#05080f] via-[#05080f]/65 to-[#05080f]/45"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[radial-gradient(ellipse_at_75%_25%,rgba(232,180,138,0.16),transparent_60%)]"
      />

      <div className="relative z-10 mx-auto w-full max-w-[1440px] px-4 pb-12 pt-24 sm:px-6 lg:px-8 lg:pb-16">
        <div className="max-w-3xl space-y-6">
          {/* Interactive Multi-City Switcher */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/45 px-3 py-1 font-mono text-[11px] uppercase tracking-[0.16em] text-[#e8b48a] backdrop-blur-md">
              <MapPin className="h-3 w-3" />
              {wardsCount > 0 ? `${wardsCount} Municipal Wards` : 'Multi-City Grid'}
            </span>

            <div className="flex flex-wrap items-center gap-1 rounded-full border border-white/12 bg-black/50 p-1 backdrop-blur-md">
              {CITIES.map((city) => {
                const selected = activeCity === city.id;
                return (
                  <button
                    key={city.id}
                    type="button"
                    onClick={() => onSelectCity(city.id)}
                    className={`cursor-pointer rounded-full px-3 py-1 text-xs font-medium transition ${
                      selected
                        ? 'bg-[#e8b48a] font-semibold text-[#2a1406]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {city.name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Primary Headline */}
          <div className="space-y-4">
            <h1 className="font-display text-4xl font-extrabold uppercase italic leading-[0.94] tracking-tight text-white sm:text-6xl lg:text-[4.25rem]">
              Safer Streets{' '}
              <span className="block text-[#e8b48a]">Start Here.</span>
            </h1>
            <p className="max-w-xl text-base leading-relaxed text-slate-200/90 sm:text-lg">
              Report road hazards, sanitation gaps, and utility failures in seconds. CivicPulse
              classifies urgency with Vision AI, dispatches ward crews across{' '}
              <span className="font-medium text-white">{activeCityLabel}</span>, and tracks
              verified closure ({resolutionRate}% verified across active SLA corridors).
            </p>
          </div>

          {/* Clean Dual CTA Bar */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              href="/report"
              className="vg-btn-primary min-h-12 px-6 text-sm font-semibold shadow-lg shadow-[#e8b48a]/15"
            >
              Report an Issue
              <ArrowUpRight className="h-4 w-4" />
            </Link>
            <a
              href="#live-map"
              className="vg-btn-glass min-h-12 px-6 text-sm font-medium text-white hover:border-[#e8b48a]/45"
            >
              Explore Live Map
              <ArrowDownRight className="h-4 w-4 text-[#e8b48a]" />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
