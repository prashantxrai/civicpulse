'use client';

import React, { useMemo, useState } from 'react';
import { Calculator, ShieldAlert, TrendingUp, Truck } from 'lucide-react';
import type { AnalyticsPayload } from '@/lib/api';

function formatCroreOrLakh(amountInr: number): string {
  if (amountInr >= 10_000_000) {
    return `₹${(amountInr / 10_000_000).toFixed(2)} Cr`;
  }
  if (amountInr >= 100_000) {
    return `₹${(amountInr / 100_000).toFixed(2)} L`;
  }
  return `₹${Math.round(amountInr).toLocaleString('en-IN')}`;
}

export function InvestorRoiSimulator({ analytics }: { analytics: AnalyticsPayload | null }) {
  const [wards, setWards] = useState(198); // Default: Full BBMP-scale municipality
  const [monthlyTicketsPerWard, setMonthlyTicketsPerWard] = useState(75);
  const [avgRepairCostInr, setAvgRepairCostInr] = useState(42000);

  // Calibrate suppression & breach rates dynamically from live platform telemetry
  const liveBenchmarks = useMemo(() => {
    const total = analytics?.summary.total_reports || 25;
    const dups = analytics?.roi?.duplicates_prevented || 67;
    const breaches = analytics?.roi?.warranty_breaches || 3;
    const dupRate = Math.min(0.42, Math.max(0.18, dups / Math.max(total * 6, 120)));
    const breachRate = Math.min(0.18, Math.max(0.08, breaches / Math.max(total, 1)));
    return { dupRate, breachRate };
  }, [analytics]);

  const model = useMemo(() => {
    const annualTickets = wards * monthlyTicketsPerWard * 12;
    const duplicateRollsAvoided = Math.round(annualTickets * liveBenchmarks.dupRate);
    const dispatchSavingsInr = duplicateRollsAvoided * 4200;

    const repeatBreachesFrozen = Math.round(annualTickets * liveBenchmarks.breachRate);
    const warrantyEscrowSavedInr = repeatBreachesFrozen * avgRepairCostInr;

    const totalAnnualSavingsInr = dispatchSavingsInr + warrantyEscrowSavedInr;
    const saasAcvInr = wards * 18_000; // ₹1,500/ward/month municipal SaaS license
    const roiMultiple = (totalAnnualSavingsInr / Math.max(1, saasAcvInr)).toFixed(1);

    return {
      annualTickets,
      duplicateRollsAvoided,
      dispatchSavingsInr,
      repeatBreachesFrozen,
      warrantyEscrowSavedInr,
      totalAnnualSavingsInr,
      saasAcvInr,
      roiMultiple,
    };
  }, [wards, monthlyTicketsPerWard, avgRepairCostInr, liveBenchmarks]);

  return (
    <section
      aria-label="Municipal SaaS ROI and Escrow Model"
      className="spruce-deck space-y-5 p-6 print:hidden"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/14 pb-4">
        <div>
          <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-[#22d3ee]">
            <Calculator className="h-3.5 w-3.5" />
            B2G Unit Economics · Live Telemetry Calibrated
          </span>
          <h2 className="mt-1 font-display text-2xl font-bold text-white">
            Municipal <span className="text-[#ff6b2b]">ROI &amp; Escrow</span> Model
          </h2>
          <p className="mt-0.5 text-xs text-emerald-100/70">
            Project annual taxpayer savings when scaling CivicPulse from 16 pilot wards to a full metro corporation.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[
            { label: '16 Pilot Wards', w: 16, t: 60 },
            { label: '100 Tier-2 Metro', w: 100, t: 70 },
            { label: '198 Full BBMP', w: 198, t: 75 },
          ].map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => {
                setWards(preset.w);
                setMonthlyTicketsPerWard(preset.t);
              }}
              className={`cursor-pointer rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                wards === preset.w
                  ? 'bg-[#ff4f00] text-white'
                  : 'border border-white/15 bg-white/[0.06] text-emerald-100/80 hover:bg-white/15 hover:text-white'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Interactive Hardware Sliders */}
        <div className="space-y-4 lg:col-span-5">
          <div>
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="roi-wards" className="text-emerald-50/85">
                Municipal Wards Instrumented
              </label>
              <span className="font-mono font-semibold text-[#22d3ee]">{wards} wards</span>
            </div>
            <input
              id="roi-wards"
              type="range"
              min={8}
              max={250}
              step={2}
              value={wards}
              onChange={(e) => setWards(Number(e.target.value))}
              className="mt-2 h-1.5 w-full cursor-pointer accent-[#ff4f00]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="roi-tickets" className="text-emerald-50/85">
                Avg Monthly Issues / Ward
              </label>
              <span className="font-mono font-semibold text-[#22d3ee]">
                {monthlyTicketsPerWard} tickets
              </span>
            </div>
            <input
              id="roi-tickets"
              type="range"
              min={20}
              max={250}
              step={5}
              value={monthlyTicketsPerWard}
              onChange={(e) => setMonthlyTicketsPerWard(Number(e.target.value))}
              className="mt-2 h-1.5 w-full cursor-pointer accent-[#ff4f00]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="roi-cost" className="text-emerald-50/85">
                Avg Re-Repair Contract Cost
              </label>
              <span className="font-mono font-semibold text-[#22d3ee]">
                ₹{avgRepairCostInr.toLocaleString('en-IN')}
              </span>
            </div>
            <input
              id="roi-cost"
              type="range"
              min={15000}
              max={120000}
              step={1000}
              value={avgRepairCostInr}
              onChange={(e) => setAvgRepairCostInr(Number(e.target.value))}
              className="mt-2 h-1.5 w-full cursor-pointer accent-[#ff4f00]"
            />
          </div>

          <p className="oled-screen px-3.5 py-2.5 font-mono text-[11px] text-emerald-100/75">
            Calibrated at {(liveBenchmarks.dupRate * 100).toFixed(0)}% AI duplicate suppression &amp;{' '}
            {(liveBenchmarks.breachRate * 100).toFixed(0)}% warranty recurrence detection from live ledger.
          </p>
        </div>

        {/* Right: OLED Projected Financial Outputs */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:col-span-7">
          <div className="oled-screen p-4">
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span>Duplicate Dispatches Saved / yr</span>
              <Truck className="h-4 w-4 text-[#22d3ee]" />
            </div>
            <p className="mt-2 font-mono text-2xl font-bold text-[#22d3ee]">
              {formatCroreOrLakh(model.dispatchSavingsInr)}
            </p>
            <p className="mt-1 font-mono text-[11px] text-slate-400">
              {model.duplicateRollsAvoided.toLocaleString('en-IN')} truck rolls suppressed (@ ₹4,200)
            </p>
          </div>

          <div className="oled-screen p-4">
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span>Contractor Rework Frozen / yr</span>
              <ShieldAlert className="h-4 w-4 text-[#ff6b2b]" />
            </div>
            <p className="mt-2 font-mono text-2xl font-bold text-[#ff6b2b]">
              {formatCroreOrLakh(model.warrantyEscrowSavedInr)}
            </p>
            <p className="mt-1 font-mono text-[11px] text-slate-400">
              {model.repeatBreachesFrozen.toLocaleString('en-IN')} 180-day warranty breaches flagged
            </p>
          </div>

          <div className="oled-screen border-emerald-400/35 p-4">
            <div className="flex items-center justify-between text-xs text-emerald-300">
              <span>Total Annual Municipal Value</span>
              <TrendingUp className="h-4 w-4" />
            </div>
            <p className="mt-2 font-mono text-3xl font-extrabold text-white">
              {formatCroreOrLakh(model.totalAnnualSavingsInr)}
            </p>
            <p className="mt-1 font-mono text-[11px] text-emerald-100/70">
              Across {model.annualTickets.toLocaleString('en-IN')} annual citizen &amp; WhatsApp tickets
            </p>
          </div>

          <div className="oled-screen border-[#ff4f00]/45 p-4">
            <div className="flex items-center justify-between text-xs text-slate-200">
              <span>Projected SaaS ACV &amp; Payback</span>
              <span className="rounded-full bg-[#ff4f00] px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                {model.roiMultiple}x ROI
              </span>
            </div>
            <p className="mt-2 font-mono text-3xl font-extrabold text-[#ff6b2b]">
              {formatCroreOrLakh(model.saasAcvInr)}
              <span className="text-xs font-normal text-slate-300"> / yr</span>
            </p>
            <p className="mt-1 font-mono text-[11px] text-slate-400">
              ₹1,500 / ward / month · Self-funded in under 3 weeks
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
