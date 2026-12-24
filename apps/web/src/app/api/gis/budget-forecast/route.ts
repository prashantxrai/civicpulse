import { NextRequest, NextResponse } from 'next/server';
import { CATEGORY_LABELS } from '@/lib/api';
import { cityNameFromParam, normalizeCityParam } from '@/lib/cities';
import { estimateReportBoq } from '@/lib/server/boq';
import { loadState } from '@/lib/server/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const state = await loadState();
  const cityParam = normalizeCityParam(req.nextUrl.searchParams.get('city'));
  const targetCity = cityNameFromParam(cityParam);

  const wards = targetCity
    ? state.wards.filter((w) => (w.city || 'Bengaluru').toLowerCase() === targetCity.toLowerCase())
    : state.wards;
  const reports = targetCity
    ? state.reports.filter((r) => (r.city || 'Bengaluru').toLowerCase() === targetCity.toLowerCase())
    : state.reports;

  let backlogImmediateInr = 0;
  let warrantyOffsetInr = 0;
  const catAcc = new Map<string, { category: string; label: string; open_count: number; backlog_inr: number; projected_qtr_inr: number }>();

  for (const r of reports) {
    const boq =
      r.boq_estimate ||
      estimateReportBoq({
        category: r.category,
        severity: r.severity,
        urgency_score: r.urgency_score,
        title: r.title,
        description: r.description,
      });
    const unitCost = r.repair_cost_inr || boq.total_estimate_inr;
    const isOpen = r.status !== 'verified_resolved';

    if (isOpen) {
      backlogImmediateInr += unitCost;
      if (r.warranty_breach) {
        warrantyOffsetInr += unitCost;
      }
    }

    const entry = catAcc.get(r.category) || {
      category: r.category,
      label: CATEGORY_LABELS[r.category] || r.category,
      open_count: 0,
      backlog_inr: 0,
      projected_qtr_inr: 0,
    };
    if (isOpen) {
      entry.open_count += 1;
      entry.backlog_inr += unitCost;
    }
    const monsoonMultiplier = ['pothole', 'drainage_blockage', 'water_leakage', 'open_manhole'].includes(r.category)
      ? 3.4
      : 2.3;
    entry.projected_qtr_inr += Math.round(unitCost * monsoonMultiplier);
    catAcc.set(r.category, entry);
  }

  const byWard = wards
    .map((w) => {
      const wReports = reports.filter((r) => r.ward_id === w.id);
      const open = wReports.filter((r) => r.status !== 'verified_resolved');
      const monsoonSensitive = open.filter((r) =>
        ['pothole', 'drainage_blockage', 'water_leakage', 'open_manhole'].includes(r.category)
      ).length;
      const immediateInr = open.reduce((sum, r) => {
        const boq =
          r.boq_estimate ||
          estimateReportBoq({ category: r.category, severity: r.severity });
        return sum + (r.repair_cost_inr || boq.total_estimate_inr);
      }, 0);
      const riskFactor = 1 + Math.min(0.65, monsoonSensitive * 0.14 + open.length * 0.06);
      const projectedQuarterInr = Math.round((immediateInr * 2.8 + w.population * 2.4) * riskFactor);
      const escrowRecoveryInr = wReports
        .filter((r) => r.warranty_breach)
        .reduce((s, r) => s + (r.repair_cost_inr || 0), 0);

      return {
        ward_id: w.id,
        ward_code: w.code,
        ward_name: w.name,
        city: w.city || 'Bengaluru',
        open_tickets: open.length,
        immediate_backlog_inr: immediateInr,
        projected_quarter_inr: projectedQuarterInr,
        contractor_warranty_recovery_inr: escrowRecoveryInr,
        net_municipal_outlay_inr: Math.max(0, projectedQuarterInr - escrowRecoveryInr),
        monsoon_risk_multiplier: Number(riskFactor.toFixed(2)),
      };
    })
    .sort((a, b) => b.net_municipal_outlay_inr - a.net_municipal_outlay_inr);

  const grossQuarterInr = byWard.reduce((s, w) => s + w.projected_quarter_inr, 0);
  const totalRecoveryInr = byWard.reduce((s, w) => s + w.contractor_warranty_recovery_inr, 0);

  return NextResponse.json({
    city: cityParam,
    horizon: 'Next Quarter (90-Day Monsoon & Maintenance Forecast)',
    model: 'civicpulse-boq-velocity-forecaster-v1',
    summary: {
      immediate_open_backlog_inr: backlogImmediateInr,
      gross_projected_quarter_inr: grossQuarterInr,
      warranty_escrow_recovery_inr: Math.max(warrantyOffsetInr, totalRecoveryInr),
      net_municipal_budget_required_inr: Math.max(0, grossQuarterInr - Math.max(warrantyOffsetInr, totalRecoveryInr)),
      preventive_desilting_reserve_inr: Math.round(grossQuarterInr * 0.14),
    },
    by_ward: byWard,
    by_category: [...catAcc.values()].sort((a, b) => b.projected_qtr_inr - a.projected_qtr_inr),
    generated_at: new Date().toISOString(),
  });
}
