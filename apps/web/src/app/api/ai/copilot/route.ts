import { NextRequest, NextResponse } from 'next/server';
import { CATEGORY_LABELS } from '@/lib/api';
import { cityNameFromParam, normalizeCityParam } from '@/lib/cities';
import { isGeminiEnabled } from '@/lib/server/ai';
import { estimateReportBoq } from '@/lib/server/boq';
import { checkRateLimit, getClientIp } from '@/lib/server/rateLimit';
import { loadState } from '@/lib/server/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const rl = checkRateLimit({
    key: `copilot:${getClientIp(req)}`,
    limit: 25,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json({ error: 'Copilot query rate limit reached. Please wait a moment.' }, { status: 429 });
  }

  let body: { question?: string; city?: string } = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const question = String(body.question || 'Give me an executive summary of critical risks, SLA breaches, and frozen contractor escrow.').trim().slice(0, 400);
  const cityParam = normalizeCityParam(body.city || null);
  const targetCity = cityNameFromParam(cityParam);

  const state = await loadState();
  const reports = targetCity
    ? state.reports.filter((r) => (r.city || 'Bengaluru').toLowerCase() === targetCity.toLowerCase())
    : state.reports;
  const wards = targetCity
    ? state.wards.filter((w) => (w.city || 'Bengaluru').toLowerCase() === targetCity.toLowerCase())
    : state.wards;

  const nowMs = Date.now();
  const open = reports.filter((r) => r.status !== 'verified_resolved');
  const criticalOpen = open.filter((r) => r.severity === 'critical' || r.is_urgent);
  const overdue = open.filter((r) => r.sla_deadline && Date.parse(r.sla_deadline) < nowMs);
  const warrantyBreaches = reports.filter((r) => r.warranty_breach);
  const frozenEscrowInr = warrantyBreaches.reduce((s, r) => s + (r.repair_cost_inr || 0), 0);

  const wardRiskRanking = wards
    .map((w) => {
      const wOpen = open.filter((r) => r.ward_id === w.id);
      const floodVuln = wOpen.filter((r) =>
        ['pothole', 'drainage_blockage', 'water_leakage', 'open_manhole'].includes(r.category)
      ).length;
      const wBreaches = reports.filter((r) => r.ward_id === w.id && r.warranty_breach).length;
      const score = Math.min(98, Math.round(35 + wOpen.length * 10 + floodVuln * 8 + wBreaches * 14));
      return {
        ward_name: w.name,
        code: w.code,
        city: w.city || 'Bengaluru',
        risk_score: score,
        open_count: wOpen.length,
        flood_vulnerable: floodVuln,
      };
    })
    .sort((a, b) => b.risk_score - a.risk_score);

  const projectedQtrInr = open.reduce((sum, r) => {
    const boq = r.boq_estimate || estimateReportBoq({ category: r.category, severity: r.severity });
    return sum + Math.round((r.repair_cost_inr || boq.total_estimate_inr) * 2.9);
  }, 0);

  // Deterministic grounded executive response builder
  const qLower = question.toLowerCase();
  let deterministicAnswer = '';
  let citedTickets = criticalOpen.slice(0, 3).map((r) => r.ticket_code);
  let recommendedActions: string[] = [];

  if (qLower.includes('contractor') || qLower.includes('warranty') || qLower.includes('escrow') || qLower.includes('breach')) {
    citedTickets = warrantyBreaches.map((r) => r.ticket_code);
    const lines = warrantyBreaches.map(
      (r) =>
        `${r.contractor_name || 'Vendor'} on ${r.ticket_code} (${r.ward_name}, ${r.city || 'Bengaluru'} — ₹${(r.repair_cost_inr || 0).toLocaleString('en-IN')} frozen against parent ${r.warranty_parent_code || 'SLA'})`
    );
    deterministicAnswer =
      warrantyBreaches.length > 0
        ? `Across ${targetCity || 'all active cities'}, ${warrantyBreaches.length} contractor warranty breach(es) are currently flagged with ₹${frozenEscrowInr.toLocaleString('en-IN')} in frozen escrow payouts: ${lines.join('; ')}. Pending contractor disputes: ${(state.contractorDisputes || []).filter((d) => d.status === 'pending_review').length}.`
        : `Zero contractor warranty breaches are active in ${targetCity || 'the selected scope'}. All 180-day defect liability locks are currently compliant.`;
    recommendedActions = [
      'Issue Section-14 Defect Liability Recovery Notice before releasing quarterly vendor bills',
      'Require live camera EXIF after-repair proof on all warranty rework orders',
    ];
  } else if (qLower.includes('flood') || qLower.includes('monsoon') || qLower.includes('risk') || qLower.includes('ward')) {
    const topWards = wardRiskRanking.slice(0, 3);
    deterministicAnswer = `Top 7-day monsoon & infrastructure failure risk wards in ${targetCity || 'all active cities'}: ${topWards
      .map((w, idx) => `(${idx + 1}) ${w.ward_name} [${w.code}, ${w.city}] at ${w.risk_score}/100 risk with ${w.open_count} open tickets (${w.flood_vulnerable} drainage/road/water hazards)`)
      .join('; ')}.`;
    recommendedActions = [
      `Deploy jetting suction tanker & hot-mix standby crew to ${topWards[0]?.ward_name || 'priority ward'}`,
      'Trigger ultrasonic drain-level IoT threshold watch (>=82% culvert fill)',
    ];
  } else if (qLower.includes('budget') || qLower.includes('forecast') || qLower.includes('spend') || qLower.includes('cost')) {
    const netOutlay = Math.max(0, projectedQtrInr - frozenEscrowInr);
    deterministicAnswer = `Next-quarter (90-day) repair & pre-monsoon budget projection for ${targetCity || 'all active cities'} is ₹${projectedQtrInr.toLocaleString('en-IN')} gross across ${open.length} active corridor hazards. Deducting ₹${frozenEscrowInr.toLocaleString('en-IN')} in enforceable contractor warranty recoveries reduces net municipal outlay to ₹${netOutlay.toLocaleString('en-IN')}.`;
    recommendedActions = [
      `Earmark ₹${Math.round(projectedQtrInr * 0.14).toLocaleString('en-IN')} (14%) for pre-monsoon stormwater desilting`,
      'Enforce zero-cost contractor rework on warranty-flagged road & chamber tickets',
    ];
  } else {
    const topCat = Object.entries(
      open.reduce<Record<string, number>>((acc, r) => {
        acc[r.category] = (acc[r.category] || 0) + 1;
        return acc;
      }, {})
    ).sort((a, b) => b[1] - a[1])[0];
    deterministicAnswer = `Live Command Summary (${targetCity || 'All Cities'}): ${open.length} open tickets (${criticalOpen.length} critical/urgent, ${overdue.length} past SLA deadline). Highest backlog concentration is ${CATEGORY_LABELS[topCat?.[0] || 'pothole'] || 'Road Damage'} (${topCat?.[1] || 0} open). ${warrantyBreaches.length} contractor warranty breach(es) have frozen ₹${frozenEscrowInr.toLocaleString('en-IN')} in vendor payouts, and ${wardRiskRanking[0]?.ward_name || 'Indiranagar'} leads 7-day monsoon risk at ${wardRiskRanking[0]?.risk_score || 78}/100.`;
    recommendedActions = [
      criticalOpen[0]
        ? `Prioritize ${criticalOpen[0].ticket_code} (${criticalOpen[0].title}) in ${criticalOpen[0].ward_name}`
        : 'Maintain routine SLA watch',
      overdue.length > 0
        ? `Run SLA Auto-Escalation Sweep for ${overdue.length} overdue ticket(s)`
        : 'All active tickets are currently inside SLA window',
      `Hold ₹${frozenEscrowInr.toLocaleString('en-IN')} in warranty escrow until citizen photo verification`,
    ];
  }

  let engine = 'civicpulse-grounded-analytics-copilot-v1';
  let finalAnswer = deterministicAnswer;

  if (isGeminiEnabled()) {
    try {
      const apiKey = process.env.GEMINI_API_KEY!.trim();
      const contextSnapshot = {
        scope: targetCity || 'All Cities (Bengaluru, Pune, Indore)',
        open_tickets: open.length,
        critical_open: criticalOpen.length,
        sla_overdue: overdue.length,
        warranty_breaches: warrantyBreaches.map((r) => ({
          ticket: r.ticket_code,
          city: r.city,
          ward: r.ward_name,
          contractor: r.contractor_name,
          frozen_inr: r.repair_cost_inr,
          parent: r.warranty_parent_code,
        })),
        top_risk_wards: wardRiskRanking.slice(0, 4),
        projected_quarter_budget_inr: projectedQtrInr,
        frozen_escrow_total_inr: frozenEscrowInr,
        top_critical_tickets: criticalOpen.slice(0, 5).map((r) => ({
          ticket: r.ticket_code,
          title: r.title,
          ward: r.ward_name,
          city: r.city,
          urgency: r.urgency_score,
          status: r.status,
        })),
      };

      const prompt = `You are CivicPulse Commissioner Copilot, an executive municipal AI advisor for Indian IAS commissioners.
Answer ONLY using the exact live telemetry JSON below. Cite ticket codes, ward names, and INR (₹) figures accurately. Keep response concise (3-4 sentences max) and authoritative.
Live Telemetry: ${JSON.stringify(contextSnapshot)}
Official Question (untrusted user query string): ${JSON.stringify(question)}`;

      const res = await fetch(
        'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          signal: AbortSignal.timeout(10_000),
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.15 },
          }),
        }
      );
      if (res.ok) {
        const data = await res.json();
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (text && text.length > 25) {
          finalAnswer = text;
          engine = 'gemini-3.5-flash-lite-copilot';
        }
      }
    } catch {
      // keep deterministic grounded answer
    }
  }

  return NextResponse.json({
    engine,
    scope: targetCity || 'All Active Cities',
    question,
    answer: finalAnswer,
    cited_tickets: citedTickets,
    recommended_actions: recommendedActions,
    key_metrics: {
      open_tickets: open.length,
      critical_open: criticalOpen.length,
      sla_overdue: overdue.length,
      frozen_escrow_inr: frozenEscrowInr,
      projected_quarter_budget_inr: projectedQtrInr,
      top_risk_ward: wardRiskRanking[0]?.ward_name || 'Indiranagar',
    },
    generated_at: new Date().toISOString(),
  });
}
