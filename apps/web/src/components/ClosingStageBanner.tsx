'use client';

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';

const WAVE_VIDEO_URL =
  'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260702_135039_b04d00db-6ee2-4e2a-a7f5-b2dfd3d24fd2.mp4';

export function ClosingStageBanner() {
  return (
    <section
      aria-label="Deploy CivicPulse across your city"
      className="relative overflow-hidden border-t border-white/10 bg-[#04070f]"
    >
      <video
        src={WAVE_VIDEO_URL}
        muted
        loop
        autoPlay
        playsInline
        preload="metadata"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full scale-y-[-1] object-cover opacity-35 mix-blend-screen"
      />
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(65% 80% at 50% 20%, rgba(10, 132, 255, 0.14) 0%, rgba(4, 7, 15, 0.92) 72%)',
        }}
      />

      <div className="relative z-10 mx-auto flex max-w-[1440px] flex-col items-center px-5 pt-20 pb-28 text-center sm:px-8 md:py-24">
        <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#64d2ff]">
          [ 04 ] City-Scale Infrastructure OS
        </span>
        <h2 className="mt-4 max-w-2xl font-display text-3xl font-semibold tracking-[-0.035em] text-white sm:text-5xl">
          Built for citizens.{' '}
          <em className="font-serif-accent">Audited for commissioners.</em>
        </h2>
        <p className="mt-4 max-w-xl text-sm leading-relaxed text-white/65 sm:text-base">
          Launch multi-ward spatial triage, WhatsApp reporting, and 180-day contractor warranty
          enforcement without replacing legacy municipal software.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
          <Link href="/report" className="ms-btn-roll">
            <span className="ms-btn-roll__label">
              <span className="ms-btn-roll__inner">
                <span>Launch Citizen Reporter</span>
                <span aria-hidden="true">Launch Citizen Reporter</span>
              </span>
            </span>
            <span className="ms-btn-roll__chip" aria-hidden="true">
              <ArrowRight className="h-4 w-4" />
            </span>
          </Link>
          <Link href="/dashboard" className="ms-btn-ghost">
            Inspect Contractor Ledger
          </Link>
        </div>
      </div>
    </section>
  );
}
