'use client';

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';

export function ClosingStageBanner() {
  return (
    <section
      aria-label="Deploy CivicPulse across your city"
      className="relative overflow-hidden border-t border-[#e8b48a]/18 bg-[#150b04]"
    >
      <img
        src="/images/city-overhead-cutaway.jpg"
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-30"
      />
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(65% 80% at 50% 25%, rgba(192, 107, 53, 0.22) 0%, rgba(21, 11, 4, 0.94) 74%)',
        }}
      />

      <div className="relative z-10 mx-auto flex max-w-[1440px] flex-col items-center px-5 pt-20 pb-28 text-center sm:px-8 md:py-24">
        <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#e8b48a]">
          [ 04 ] Production Civic Intelligence · Prashant Rai, CSE Engineer
        </span>
        <h2 className="mt-4 max-w-2xl font-display text-3xl font-extrabold uppercase tracking-[-0.025em] text-white sm:text-5xl">
          BUILT FOR CITIZENS.
          <br />
          <span className="text-[#e8b48a]">AUDITED FOR COMMISSIONERS.</span>
        </h2>
        <p className="mt-4 max-w-xl text-sm leading-relaxed text-white/75 sm:text-base">
          Full-stack civic governance system by <strong className="text-white">Prashant Rai (CSE Engineer)</strong> — uniting Vision AI triage, multi-city DBSCAN GIS, WhatsApp reporting, and 180-day contractor warranty enforcement.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
          <Link
            href="/report"
            className="inline-flex items-center gap-2 rounded-full bg-[#e8b48a] px-7 py-3.5 text-sm font-semibold text-[#2a1406] shadow-[0_12px_30px_rgba(192,107,53,0.45)] transition hover:brightness-105"
          >
            Launch Citizen Reporter
            <ArrowRight className="h-4 w-4" />
          </Link>
          <a
            href="#live-workbench"
            className="rounded-full border border-[#30d158]/50 bg-[#150b04]/75 px-6 py-3.5 text-sm font-semibold text-[#30d158] backdrop-blur-md transition hover:border-[#30d158] hover:bg-[#150b04]/95"
          >
            Run Live Backend Check
          </a>
          <Link
            href="/dashboard"
            className="rounded-full border border-[#e8b48a]/55 bg-[#150b04]/70 px-6 py-3.5 text-sm font-semibold text-white backdrop-blur-md transition hover:border-[#e8b48a] hover:bg-[#150b04]/90"
          >
            Inspect Contractor Ledger
          </Link>
        </div>
      </div>
    </section>
  );
}
