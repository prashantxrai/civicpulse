'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Award, CheckCircle2, ShieldAlert, TrendingUp } from 'lucide-react';
import { InvestorRoiSimulator } from '@/components/InvestorRoiSimulator';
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
      const civicGradeScore = Math.max(18, Math.min(99, 100 - urgencyPenalty - w.urgent_reports * 8 + Math.round(resolutionPct * 0.3)));
      return { ...w, resolutionPct, civicGradeScore };
    })
    .sort((a, b) => b.civicGradeScore - a.civicGradeScore);

  return (
    <div className="mx-auto max-w-[1440px] space-y-8 px-4 pt-24 pb-24 sm:px-6 md:pb-14">
      <div className="flex flex-col justify-between gap-4 border-b border-white/10 pb-5 lg:flex-row lg:items-end">
        <div>
          <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#e8b48a]">
            [ Public Transparency Index ] Live SLA &amp; Contractor Scorecard
          </span>
          <h1 className="mt-1.5 font-display text-3xl font-semibold text-white sm:text-4xl">
            City <em className="font-serif-accent">accountability</em> leaderboard
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Open citizen view ranking municipal wards by verified resolution velocity and contractor defect compliance.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedCity('all')}
            className={`cursor-pointer rounded-full px-3 py-1 text-xs font-medium transition ${
              selectedCity === 'all'
                ? 'bg-[#e8b48a] font-semibold text-[#2a1406]'
                : 'border border-white/12 bg-white/[0.04] text-slate-300 hover:bg-white/10'
            }`}
          >
            All 3 Cities
          </button>
          {CITIES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setSelectedCity(c.id)}
              className={`cursor-pointer rounded-full px-3 py-1 text-xs font-medium transition ${
                selectedCity === c.id
                  ? 'bg-[#e8b48a] font-semibold text-[#2a1406]'
                  : 'border border-white/12 bg-white/[0.04] text-slate-300 hover:bg-white/10'
              }`}
            >
              {c.name} · {c.authority}
            </button>
          ))}
        </div>
      </div>

      {/* Top Public KPI Bar */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="copper-surface p-5">
          <p className="text-xs text-white/60">Active Municipal Wards</p>
          <p className="mt-2 font-mono text-3xl font-bold text-white">{wards.length}</p>
        </div>
        <div className="copper-surface p-5">
          <p className="text-xs text-white/60">SLA Compliance</p>
          <p className="mt-2 font-mono text-3xl font-bold text-[#30d158]">
            {analytics?.roi?.sla_compliance_pct ?? 0}%
          </p>
        </div>
        <div className="copper-surface p-5">
          <p className="text-xs text-white/60">Duplicate Dispatches Avoided</p>
          <p className="mt-2 font-mono text-3xl font-bold text-[#e8b48a]">
            ₹{(analytics?.roi?.truck_rolls_saved_inr ?? 0).toLocaleString('en-IN')}
          </p>
        </div>
        <div className="copper-surface p-5">
          <p className="text-xs text-white/60">Warranty Payouts Frozen</p>
          <p className="mt-2 font-mono text-3xl font-bold text-rose-400">
            ₹{(analytics?.roi?.frozen_payouts_inr ?? 0).toLocaleString('en-IN')}
          </p>
        </div>
      </section>

      {/* Ranked Wards + Contractor Public Ledger */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="vg-panel p-6 lg:col-span-6">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <h2 className="inline-flex items-center gap-2 text-base font-semibold text-white">
              <Award className="h-4 w-4 text-[#e8b48a]" />
              Ward Transparency Rankings
            </h2>
            <span className="font-mono text-xs text-slate-400">
              {loading ? 'Updating…' : `${rankedWards.length} wards scored`}
            </span>
          </div>

          <div className="mt-4 space-y-2.5">
            {rankedWards.map((w, idx) => (
              <div
                key={w.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#e8b48a]/35 bg-[#e8b48a]/12 font-mono text-xs font-bold text-[#e8b48a]">
                    #{idx + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-white">
                      {w.name}{' '}
                      <span className="font-mono text-[11px] font-normal text-slate-400">
                        {w.code} · {w.city}
                      </span>
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Head: {w.department_head} · {w.open_reports} open · {w.resolved_reports} verified
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <span
                    className={`font-mono text-sm font-bold ${
                      w.civicGradeScore >= 75
                        ? 'text-emerald-400'
                        : w.civicGradeScore >= 55
                          ? 'text-[#e8b48a]'
                          : 'text-rose-400'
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

        <section className="vg-panel p-6 lg:col-span-6">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <h2 className="inline-flex items-center gap-2 text-base font-semibold text-white">
              <TrendingUp className="h-4 w-4 text-sky-400" />
              Public Contractor Warranty Standings
            </h2>
            <Link href="/dashboard" className="font-mono text-xs text-[#e8b48a] hover:underline">
              Authority Notices →
            </Link>
          </div>

          <div className="mt-4 space-y-2.5">
            {(analytics?.contractors || []).map((c) => (
              <div
                key={c.contractor_name}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3"
              >
                <div>
                  <p className="text-sm font-semibold text-white">{c.contractor_name}</p>
                  <p className="mt-0.5 font-mono text-[11px] text-slate-400">
                    {c.tickets_handled} jobs · {c.verified_count} AI-verified · ₹
                    {c.total_budget_inr.toLocaleString('en-IN')} contract value
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {c.warranty_breaches > 0 ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-rose-400/35 bg-rose-500/15 px-3 py-1 text-[11px] font-semibold text-rose-200">
                      <ShieldAlert className="h-3.5 w-3.5" />
                      {c.warranty_breaches} Breach · Escrow Hold
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3 py-1 text-[11px] font-semibold text-emerald-200">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Compliant
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Investor Municipal ROI Simulator */}
      <InvestorRoiSimulator analytics={analytics} />

      {/* Open Municipal Data API & Embeddable Ward Widget Bar */}
      <section className="copper-surface flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#e8b48a]">
            Open Municipal Data API &amp; Adopt-a-Ward Embed
          </p>
          <p className="mt-1 text-xs text-white/75">
            Journalists, RWAs, and researchers can embed live ward health widgets or query zero-PII JSON telemetry directly.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
          <a
            href="/api/public/summary?city=bengaluru"
            target="_blank"
            rel="noreferrer"
            className="vg-btn-glass min-h-8 px-3 text-[11px]"
          >
            /api/public/summary ↗
          </a>
          <a
            href="/api/gis/risk?city=all"
            target="_blank"
            rel="noreferrer"
            className="vg-btn-glass min-h-8 px-3 text-[11px]"
          >
            /api/gis/risk ↗
          </a>
          <Link
            href="/embed/ward/BLR-W080"
            className="vg-btn-primary min-h-8 px-3.5 text-[11px]"
          >
            Live Ward Widget →
          </Link>
        </div>
      </section>
    </div>
  );
}
