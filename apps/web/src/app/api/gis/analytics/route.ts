import { NextRequest, NextResponse } from 'next/server';
import { CITIES, cityNameFromParam, normalizeCityParam } from '@/lib/cities';
import type { ContractorMetric } from '@/lib/api';
import { isGeminiEnabled } from '@/lib/server/ai';
import { detectHotspots } from '@/lib/server/gis';
import { loadState, stripEmbedding } from '@/lib/server/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const state = await loadState();
  const cityParam = normalizeCityParam(req.nextUrl.searchParams.get('city'));
  const targetCity = cityNameFromParam(cityParam);

  const cityReports = targetCity
    ? state.reports.filter((r) => (r.city || 'Bengaluru').toLowerCase() === targetCity.toLowerCase())
    : state.reports;
  const cleanReports = cityReports.map(stripEmbedding);

  const total = cleanReports.length;
  const resolved = cleanReports.filter((r) => r.status === 'verified_resolved');
  const open = cleanReports.filter((r) => r.status !== 'verified_resolved');
  const pendingVer = cleanReports.filter((r) => r.status === 'resolved_pending_verification');
  const urgentOpen = open.filter((r) => r.is_urgent || r.severity === 'critical');
  const unassigned = open.filter((r) => !r.assigned_worker_id);
  const avgUrgency =
    total > 0
      ? Number((cleanReports.reduce((s, r) => s + r.urgency_score, 0) / total).toFixed(1))
      : 0;
  const hotspots = detectHotspots(cleanReports);

  const catMap = new Map<string, { category: string; total: number; open: number; resolved: number }>();
  const sevMap = new Map<string, number>();
  const deptMap = new Map<string, { department: string; total: number; resolved: number; open: number }>();
  const contractorAcc = new Map<
    string,
    {
      contractor_name: string;
      tickets_handled: number;
      verified_count: number;
      warranty_breaches: number;
      total_budget_inr: number;
      scores: number[];
    }
  >();

  let dupSuppressed = 0;
  let warrantyBreaches = 0;
  let frozenPayoutsInr = 0;
  let auditedContractValueInr = 0;
  let slaCompliantCount = 0;
  const nowMs = Date.now();

  for (const r of cleanReports) {
    const c = catMap.get(r.category) || { category: r.category, total: 0, open: 0, resolved: 0 };
    c.total++;
    if (r.status === 'verified_resolved') c.resolved++;
    else c.open++;
    catMap.set(r.category, c);

    sevMap.set(r.severity, (sevMap.get(r.severity) || 0) + 1);

    const d = deptMap.get(r.department) || { department: r.department, total: 0, resolved: 0, open: 0 };
    d.total++;
    if (r.status === 'verified_resolved') d.resolved++;
    else d.open++;
    deptMap.set(r.department, d);

    const dupCount = Array.isArray(r.ai_analysis?.duplicates) ? r.ai_analysis.duplicates.length : 0;
    const clusteredSupports = Math.floor(Math.max(0, (r.upvotes || 1) - 1) / 5);
    dupSuppressed += dupCount + clusteredSupports;

    const cost = r.repair_cost_inr || 0;
    auditedContractValueInr += cost;
    if (r.warranty_breach) {
      warrantyBreaches++;
      frozenPayoutsInr += cost;
    }

    const isResolvedLike =
      r.status === 'verified_resolved' || r.status === 'resolved_pending_verification';
    if (isResolvedLike ? !r.warranty_breach : !r.sla_deadline || Date.parse(r.sla_deadline) >= nowMs) {
      slaCompliantCount++;
    }

    if (r.contractor_name) {
      const existing = contractorAcc.get(r.contractor_name) || {
        contractor_name: r.contractor_name,
        tickets_handled: 0,
        verified_count: 0,
        warranty_breaches: 0,
        total_budget_inr: 0,
        scores: [],
      };
      existing.tickets_handled++;
      if (isResolvedLike) existing.verified_count++;
      if (r.warranty_breach) existing.warranty_breaches++;
      existing.total_budget_inr += cost;
      if (r.verification_analysis?.verification_score != null) {
        existing.scores.push(r.verification_analysis.verification_score);
      }
      contractorAcc.set(r.contractor_name, existing);
    }
  }

  const contractors: ContractorMetric[] = [...contractorAcc.values()]
    .map((c) => {
      const avgScore =
        c.scores.length > 0
          ? Number((c.scores.reduce((s, n) => s + n, 0) / c.scores.length).toFixed(1))
          : null;
      const verifyRate = c.tickets_handled > 0 ? (c.verified_count / c.tickets_handled) * 100 : 100;
      const baseReliability =
        (avgScore ?? 80) * 0.45 + verifyRate * 0.25 + 30 - c.warranty_breaches * 32;
      const reliability_score = Math.max(15, Math.min(99, Math.round(baseReliability)));
      const bid_status: 'approved' | 'watch' | 'bid_review_required' =
        c.warranty_breaches > 0 || reliability_score < 60
          ? 'bid_review_required'
          : reliability_score < 78
            ? 'watch'
            : 'approved';
      return {
        contractor_name: c.contractor_name,
        tickets_handled: c.tickets_handled,
        verified_count: c.verified_count,
        warranty_breaches: c.warranty_breaches,
        total_budget_inr: c.total_budget_inr,
        avg_verification_score: avgScore,
        reliability_score,
        bid_status,
      };
    })
    .sort((a, b) => b.warranty_breaches - a.warranty_breaches || (a.reliability_score ?? 100) - (b.reliability_score ?? 100));

  return NextResponse.json({
    city: cityParam,
    cities_active: CITIES.length,
    summary: {
      total_reports: total,
      open_reports: open.length,
      verified_resolved: resolved.length,
      pending_verification: pendingVer.length,
      urgent_open: urgentOpen.length,
      unassigned_queue: unassigned.length,
      avg_urgency: avgUrgency,
      hotspot_count: hotspots.length,
      resolution_rate_pct: total > 0 ? Math.round((resolved.length / total) * 100) : 0,
    },
    roi: {
      duplicates_prevented: dupSuppressed,
      truck_rolls_saved_inr: dupSuppressed * 4200,
      warranty_breaches: warrantyBreaches,
      frozen_payouts_inr: frozenPayoutsInr,
      sla_compliance_pct: total > 0 ? Math.round((slaCompliantCount / total) * 100) : 100,
      audited_contract_value_inr: auditedContractValueInr,
    },
    contractors,
    by_category: [...catMap.values()].sort((a, b) => b.total - a.total),
    by_severity: [...sevMap.entries()].map(([severity, count]) => ({ severity, count })),
    by_department: [...deptMap.values()].sort((a, b) => b.total - a.total),
    hotspots,
    ai_engine: {
      reachable: true,
      gemini_vision_enabled: isGeminiEnabled(),
    },
  });
}
