'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Award } from 'lucide-react';

import { apiFetch, type AnalyticsPayload, type WardMetrics } from '@/lib/api';
import { CITIES, type CityId } from '@/lib/cities';

export default function PublicScorecardPage() {
  const [selectedCity, setSelectedCity] = useState<CityId | 'all'>('all');
  const [wards, setWards] = useState<WardMetrics[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);

  const loadScorecard = useCallback(async () => {
    setLoading(true);
    try {
      const [wardRes, anaRes] = await Promise.all([
        apiFetch<{ wards: WardMetrics[] }>(`/api/gis/wards?city=${selectedCity}`),
        apiFetch<AnalyticsPayload>(`/api/gis/analytics?city=${selectedCity}`),
      ]);
      setWards(wardRes.wards);
      setAnalytics(anaRes);
    } finally {
      setLoading(false);
    }
  }, [selectedCity]);

  useEffect(() => {
    loadScorecard();
  }, [loadScorecard]);

  const rankedWards = [...wards]
    .map((w) => {
      const total = Math.max(1, w.total_reports);
      const resolutionPct = Math.round((w.resolved_reports / total) * 100);
      const urgencyPenalty = Math.round((w.avg_open_urgency ?? 40) * 0.35);
      const civicGradeScore = Math.max(
        18,
        Math.min(99, 100 - urgencyPenalty - w.urgent_reports * 8 + Math.round(resolutionPct * 0.3))
      );
      return { ...w, resolutionPct, civicGradeScore };
    })
    .sort((a, b) => b.civicGradeScore - a.civicGradeScore);

  return (
    <div className="mx-auto max-w-[1440px] space-y-8 px-4 pt-24 pb-28 sm:px-6 md:pb-14">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-900/10 pb-5 lg:flex-row lg:items-end">
        <div>
          <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-[#ff4f00]">
            [ Public Transparency Index ] Live SLA &amp; Civic Scorecard
          </span>
          <h1 className="mt-1.5 font-display text-3xl font-bold text-slate-950 sm:text-4xl">
            City <span className="text-[#0b2b26]">accountability</span> leaderboard
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Open citizen view ranking municipal wards by verified resolution velocity and SLA compliance.
          </p>
        </div>

        <div className="ios-seg-track flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => setSelectedCity('all')}
            className={`cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition ${
              selectedCity === 'all' ? 'ios-seg-active' : 'text-slate-600 hover:text-slate-950'
            }`}
          >
            All 3 Cities
          </button>
          {CITIES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setSelectedCity(c.id)}
              className={`cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition ${
                selectedCity === c.id ? 'ios-seg-active' : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              {c.name} · {c.authority}
            </button>
          ))}
        </div>
      </div>

      {/* Top Botanical Spruce & OLED KPI Bar */}
      <section className="spruce-deck grid grid-cols-2 gap-3 p-4 sm:gap-4 sm:p-5 lg:grid-cols-4">
        <div className="oled-screen min-w-0 p-3.5 sm:p-4">
          <p className="font-mono text-[10px] uppercase text-slate-400 sm:text-[11px]">Active Municipal Wards</p>
          <p className="mt-2 font-mono text-[19px] font-bold leading-tight tracking-tight text-white sm:text-2xl lg:text-3xl">
            {loading && wards.length === 0 ? '—' : wards.length}
          </p>
        </div>
        <div className="oled-screen min-w-0 p-3.5 sm:p-4">
          <p className="font-mono text-[10px] uppercase text-slate-400 sm:text-[11px]">SLA Compliance</p>
          <p className="mt-2 font-mono text-[19px] font-bold leading-tight tracking-tight text-emerald-400 sm:text-2xl lg:text-3xl">
            {loading && !analytics ? '—' : `${analytics?.roi?.sla_compliance_pct ?? 0}%`}
          </p>
        </div>
        <div className="oled-screen min-w-0 p-3.5 sm:p-4">
          <p className="font-mono text-[10px] uppercase text-slate-400 sm:text-[11px]">Duplicate Dispatches Avoided</p>
          <p className="mt-2 font-mono text-[19px] font-bold leading-tight tracking-tight text-[#22d3ee] sm:text-2xl lg:text-3xl">
            {loading && !analytics
              ? '—'
              : `₹${(analytics?.roi?.truck_rolls_saved_inr ?? 0).toLocaleString('en-IN')}`}
          </p>
        </div>
        <div className="oled-screen min-w-0 p-3.5 sm:p-4">
          <p className="font-mono text-[10px] uppercase text-slate-400 sm:text-[11px]">Warranty Payouts Frozen</p>
          <p className="mt-2 font-mono text-[19px] font-bold leading-tight tracking-tight text-[#ff6b2b] sm:text-2xl lg:text-3xl">
            {loading && !analytics
              ? '—'
              : `₹${(analytics?.roi?.frozen_payouts_inr ?? 0).toLocaleString('en-IN')}`}
          </p>
        </div>
      </section>

      {/* Ranked Wards Leaderboard */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="vg-panel p-6 lg:col-span-12">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-900/10 pb-3">
            <h2 className="inline-flex items-center gap-2 text-base font-bold text-slate-900">
              <Award className="h-4 w-4 text-[#ff4f00]" />
              Ward Transparency Rankings
            </h2>
            <div className="flex items-center gap-3">
              <span className="font-mono text-xs text-slate-500">
                {loading ? 'Updating…' : `${rankedWards.length} wards scored`}
              </span>
              <Link
                href="/contractors"
                className="vg-btn-glass min-h-8 px-3 font-mono text-xs font-semibold text-[#0b2b26]"
              >
                Contractor Escrow Ledger →
              </Link>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
            {rankedWards.map((w, idx) => (
              <div
                key={w.id}
                className="vg-cell flex items-center justify-between gap-3 px-4 py-3"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#0b2b26] font-mono text-xs font-bold text-white">
                    #{idx + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-slate-900">
                      {w.name}{' '}
                      <span className="font-mono text-[11px] font-medium text-slate-500">
                        {w.code} · {w.city}
                      </span>
                    </p>
                    <p className="text-[11px] text-slate-600">
                      Head: {w.department_head} · {w.open_reports} open · {w.resolved_reports} verified
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <span
                    className={`font-mono text-sm font-bold ${
                      w.civicGradeScore >= 75
                        ? 'text-emerald-700'
                        : w.civicGradeScore >= 55
                          ? 'text-amber-700'
                          : 'text-rose-700'
                    }`}
                  >
                    {w.civicGradeScore}/100
                  </span>
                  <p className="font-mono text-[10px] text-slate-500">Civic Index</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Open Municipal Data API & Embeddable Ward Widget Bar */}
      <section className="spruce-deck flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#22d3ee]">
            Open Municipal Transparency Feeds
          </p>
          <p className="mt-1 text-sm font-bold text-white">
            Embed any live ward scorecard or pull open telemetry JSON feeds
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/embed/ward/BLR-W080"
            className="vg-btn-glass min-h-9 px-3.5 text-xs"
          >
            Embed Widget (BLR-W080) →
          </Link>
          <a
            href="/api/public/summary"
            target="_blank"
            rel="noreferrer"
            className="vg-btn-primary min-h-9 px-4 text-xs"
          >
            Open Summary JSON ↗
          </a>
        </div>
      </section>
    </div>
  );
}
