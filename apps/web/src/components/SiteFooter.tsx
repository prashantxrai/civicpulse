'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Code2, ExternalLink, Terminal } from 'lucide-react';

interface HealthMini {
  ok: boolean;
  storage: string;
  gemini_vision_enabled: boolean;
  web_push_enabled: boolean;
  reports_count: number;
  wards_count: number;
}

export function SiteFooter() {
  const pathname = usePathname();
  const [health, setHealth] = useState<HealthMini | null>(null);
  const isEmbedRoute = pathname?.startsWith('/embed');

  useEffect(() => {
    if (isEmbedRoute) return;
    let active = true;
    fetch('/api/health', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: HealthMini | null) => {
        if (active && data?.ok) setHealth(data);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [isEmbedRoute]);

  if (isEmbedRoute) {
    return null;
  }

  return (
    <footer className="border-t border-[#10b981]/20 bg-[#0b2b26] px-5 pt-10 pb-28 text-xs text-emerald-100/80 sm:px-8 md:pb-10 print:hidden">
      <div className="mx-auto flex max-w-[1440px] flex-col gap-6 md:flex-row md:items-center md:justify-between">
        {/* Identity & Live Neon Telemetry Strip */}
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-display text-sm font-bold uppercase tracking-tight text-white">
              CIVIC<span className="text-[#ff6b2b]">PULSE</span>
            </span>
            <span className="rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-white">
              Urban Twin OS
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-400/15 px-2.5 py-0.5 font-mono text-[10px] text-emerald-200">
              <span className="h-1.5 w-1.5 rounded-full bg-[#22c55e]" />
              {health
                ? `${
                    health.storage === 'postgresql-postgis'
                      ? 'Neon PostgreSQL'
                      : health.storage === 'vercel-blob'
                        ? 'Vercel Blob'
                        : 'Encrypted Store'
                  } · ${health.reports_count} Persisted Records`
                : 'PostgreSQL Live'}
            </span>
          </div>
          <p className="flex flex-wrap items-center gap-1.5 text-sm font-medium text-white">
            <Code2 className="h-4 w-4 text-[#22d3ee]" />
            <span>
              Designed &amp; Engineered by{' '}
              <strong className="text-[#22d3ee]">Prashant Rai</strong>, CSE Engineer
            </span>
          </p>
          <p className="font-mono text-[11px] text-emerald-100/85">
            Municipal AI + Spatial Digital Twin · Next.js 15 · Neon PostgreSQL ·{' '}
            {health?.gemini_vision_enabled ? 'Gemini Vision AI' : 'Edge CV'} · GeoJSON Polygons ·
            SHA-256 RTI Chain
          </p>
        </div>

        {/* Navigation Links */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 font-medium text-emerald-50/85">
          <Link href="/telemetry" className="inline-flex items-center gap-1 transition hover:text-[#22d3ee]">
            <Terminal className="h-3.5 w-3.5 text-[#22d3ee]" />
            System Telemetry
          </Link>
          <Link href="/report" className="transition hover:text-white">
            AI Reporter
          </Link>
          <Link href="/dashboard" className="transition hover:text-white">
            Authority Hub
          </Link>
          <Link href="/scorecard" className="transition hover:text-white">
            Ward Scorecard
          </Link>
          <Link href="/field" className="transition hover:text-white">
            Field Ops
          </Link>
          <Link href="/contractors" className="transition hover:text-white">
            Contractors
          </Link>
          <Link href="/onboarding" className="transition hover:text-white">
            City SaaS
          </Link>
          <a
            href="/api/audit/ledger"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-mono text-[11px] text-emerald-300 transition hover:underline"
          >
            SHA-256 Audit
            <ExternalLink className="h-3 w-3" />
          </a>
          <a
            href="/api/telemetry"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-mono text-[11px] text-[#22d3ee] transition hover:underline"
          >
            Telemetry JSON
            <ExternalLink className="h-3 w-3" />
          </a>
          <a
            href="https://github.com/prashantxrai/civicpulse"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 transition hover:text-white"
          >
            GitHub
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>
    </footer>
  );
}
