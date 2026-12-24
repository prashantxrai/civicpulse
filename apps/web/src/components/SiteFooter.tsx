'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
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
  const [health, setHealth] = useState<HealthMini | null>(null);

  useEffect(() => {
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
  }, []);

  return (
    <footer className="border-t border-[#e8b48a]/18 bg-[#0e0703] px-5 pt-10 pb-24 text-xs text-white/70 sm:px-8 md:pb-10 print:hidden">
      <div className="mx-auto flex max-w-[1440px] flex-col gap-6 md:flex-row md:items-center md:justify-between">
        {/* Creator & Project Engineering Identity */}
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-display text-sm font-extrabold uppercase tracking-tight text-white">
              CIVIC<span className="text-[#e8b48a]">PULSE</span>
            </span>
            <span className="rounded-full border border-[#e8b48a]/35 bg-[#e8b48a]/12 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#e8b48a]">
              Production Cloud
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#30d158]/35 bg-[#30d158]/10 px-2.5 py-0.5 font-mono text-[10px] text-[#30d158]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#30d158]" />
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
            <Code2 className="h-4 w-4 text-[#e8b48a]" />
            <span>
              Designed &amp; Engineered by{' '}
              <strong className="text-[#e8b48a]">Prashant Rai</strong>, CSE Engineer
            </span>
          </p>
          <p className="font-mono text-[11px] text-white/50">
            Municipal AI + Spatial GIS Platform · Next.js 15 · Neon PostgreSQL ·{' '}
            {health?.gemini_vision_enabled ? 'Gemini Vision AI' : 'Edge CV'} · GeoJSON Polygons ·
            SHA-256 RTI Chain · Web Push
          </p>
        </div>

        {/* Live Module & API Quick Links */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 font-medium text-white/75">
          <Link href="/#live-workbench" className="inline-flex items-center gap-1 transition hover:text-[#e8b48a]">
            <Terminal className="h-3.5 w-3.5 text-[#e8b48a]" />
            Backend Console
          </Link>
          <Link href="/report" className="transition hover:text-[#e8b48a]">
            AI Reporter
          </Link>
          <Link href="/dashboard" className="transition hover:text-[#e8b48a]">
            Authority Hub
          </Link>
          <Link href="/scorecard" className="transition hover:text-[#e8b48a]">
            Ward Scorecard
          </Link>
          <Link href="/field" className="transition hover:text-[#e8b48a]">
            Field Ops
          </Link>
          <Link href="/contractors" className="transition hover:text-[#e8b48a]">
            Contractors
          </Link>
          <Link href="/onboarding" className="transition hover:text-[#e8b48a]">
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
            href="/api/system/status"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-mono text-[11px] text-[#e8b48a] transition hover:underline"
          >
            /api/system/status
            <ExternalLink className="h-3 w-3" />
          </a>
          <a
            href="https://github.com/prashantxrai/civicpulse"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 transition hover:text-[#e8b48a]"
          >
            GitHub
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>
    </footer>
  );
}
