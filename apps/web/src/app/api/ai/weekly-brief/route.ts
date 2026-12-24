import { NextRequest, NextResponse } from 'next/server';
import { cityNameFromParam, normalizeCityParam } from '@/lib/cities';
import { estimateReportBoq } from '@/lib/server/boq';
import { computeAuditChain } from '@/lib/server/forensics';
import { loadState } from '@/lib/server/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const state = await loadState();
  const cityParam = normalizeCityParam(req.nextUrl.searchParams.get('city'));
  const targetCity = cityNameFromParam(cityParam);
  const format = req.nextUrl.searchParams.get('format')?.toLowerCase();

  const reports = targetCity
    ? state.reports.filter((r) => (r.city || 'Bengaluru').toLowerCase() === targetCity.toLowerCase())
    : state.reports;
  const wards = targetCity
    ? state.wards.filter((w) => (w.city || 'Bengaluru').toLowerCase() === targetCity.toLowerCase())
    : state.wards;

  const open = reports.filter((r) => r.status !== 'verified_resolved');
  const resolved = reports.filter((r) => r.status === 'verified_resolved');
  const criticalOpen = open.filter((r) => r.severity === 'critical' || r.is_urgent);
  const breaches = reports.filter((r) => r.warranty_breach);
  const frozenEscrowInr = breaches.reduce((s, r) => s + (r.repair_cost_inr || 0), 0);
  const chain = computeAuditChain(state.events);

  const qtrForecastInr = open.reduce((sum, r) => {
    const boq = r.boq_estimate || estimateReportBoq({ category: r.category, severity: r.severity });
    return sum + Math.round((r.repair_cost_inr || boq.total_estimate_inr) * 2.9);
  }, 0);

  const worstWards = wards
    .map((w) => {
      const wOpen = open.filter((r) => r.ward_id === w.id);
      const urgent = wOpen.filter((r) => r.is_urgent || r.severity === 'critical').length;
      return {
        name: w.name,
        code: w.code,
        city: w.city || 'Bengaluru',
        head: w.department_head,
        open: wOpen.length,
        urgent,
      };
    })
    .sort((a, b) => b.urgent - a.urgent || b.open - a.open)
    .slice(0, 3);

  const dateLabel = new Date().toISOString().slice(0, 10);
  const scopeLabel = targetCity || 'Multi-City Grid (Bengaluru · Pune · Indore)';

  const markdown = [
    `# CivicPulse · Weekly Municipal Commissioner Brief`,
    `**Scope:** ${scopeLabel}  |  **Generated:** ${dateLabel}  |  **Audit Root:** \`${chain.chain_root_hash.slice(0, 16)}…\``,
    '',
    `## 1. Operational SLA & Dispatch Posture`,
    `- **Total Audited Tickets:** ${reports.length} (${resolved.length} citizen-verified closed, ${open.length} active open)`,
    `- **Critical / Life-Safety Queue:** ${criticalOpen.length} tickets requiring <= 12h SLA turnaround`,
    `- **Active GPS Field Crews:** ${(state.crewLocations || []).length} units broadcasting live duty telemetry`,
    `- **CPGRAMS / State Portal Sync:** ${(state.cpgramsSyncLog || []).length} grievances reconciled bi-directionally`,
    '',
    `## 2. Priority Hotspot Wards (7-Day Pre-Monsoon Watch)`,
    ...worstWards.map(
      (w, idx) =>
        `${idx + 1}. **${w.name} (${w.code}, ${w.city})** — ${w.open} open (${w.urgent} critical) · Nodal Officer: *${w.head}*`
    ),
    '',
    `## 3. Contractor Defect Liability & Frozen Escrow`,
    ...(breaches.length > 0
      ? breaches.map(
          (b) =>
            `- **${b.contractor_name || 'Vendor'}** · \`${b.ticket_code}\` (${b.ward_name}) — **₹${(b.repair_cost_inr || 0).toLocaleString('en-IN')} FROZEN** (recurred inside 180-day warranty of \`${b.warranty_parent_code || 'prior patch'}\`)`
        )
      : ['- Zero contractor warranty breaches in current reporting window.']),
    '',
    `## 4. 90-Day Budget & Escrow Recovery Outlook`,
    `- **Gross Projected Quarter Repair Demand:** ₹${qtrForecastInr.toLocaleString('en-IN')}`,
    `- **Contractor Warranty Escrow Offset:** -₹${frozenEscrowInr.toLocaleString('en-IN')}`,
    `- **Net Municipal Treasury Outlay:** **₹${Math.max(0, qtrForecastInr - frozenEscrowInr).toLocaleString('en-IN')}**`,
  ].join('\n');

  if (format === 'markdown') {
    return new NextResponse(markdown, {
      status: 200,
      headers: {
        'Content-Type': 'text/markdown; charset=utf-8',
        'Content-Disposition': `attachment; filename="CivicPulse-Weekly-Brief-${dateLabel}.md"`,
      },
    });
  }

  return NextResponse.json({
    scope: scopeLabel,
    generated_at: new Date().toISOString(),
    chain_root_hash: chain.chain_root_hash,
    kpis: {
      total_reports: reports.length,
      open_reports: open.length,
      critical_open: criticalOpen.length,
      verified_resolved: resolved.length,
      warranty_breaches: breaches.length,
      frozen_escrow_inr: frozenEscrowInr,
      net_quarter_budget_inr: Math.max(0, qtrForecastInr - frozenEscrowInr),
    },
    priority_wards: worstWards,
    markdown,
  });
}
