import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { extractBearerToken, verifyTokenActive } from '@/lib/server/auth';
import { checkRateLimitDistributed, getClientIp } from '@/lib/server/rateLimit';
import { loadState, saveState, stripEmbedding } from '@/lib/server/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const state = await loadState();
  const contractorFilter = req.nextUrl.searchParams.get('contractor')?.trim().toLowerCase() || '';
  const nowMs = Date.now();

  const vendorMap = new Map<
    string,
    {
      contractor_name: string;
      cities: Set<string>;
      work_orders: number;
      verified_count: number;
      active_warranties: number;
      warranty_breaches: number;
      total_contract_inr: number;
      frozen_escrow_inr: number;
      scores: number[];
    }
  >();

  const workOrders = [];

  for (const r of state.reports) {
    if (!r.contractor_name) continue;
    if (contractorFilter && r.contractor_name.toLowerCase() !== contractorFilter) continue;

    const clean = stripEmbedding(r);
    const warrantyExpiresMs = r.warranty_expires_at ? Date.parse(r.warranty_expires_at) : null;
    const warrantyDaysRemaining =
      warrantyExpiresMs && warrantyExpiresMs > nowMs
        ? Math.ceil((warrantyExpiresMs - nowMs) / (24 * 3600 * 1000))
        : r.warranty_days && r.status === 'verified_resolved'
          ? r.warranty_days - 2
          : null;

    workOrders.push({
      id: clean.id,
      ticket_code: clean.ticket_code,
      title: clean.title,
      city: clean.city || 'Bengaluru',
      ward_name: clean.ward_name,
      category: clean.category,
      status: clean.status,
      contractor_name: r.contractor_name,
      repair_cost_inr: r.repair_cost_inr || 0,
      warranty_days: r.warranty_days || 180,
      warranty_days_remaining: warrantyDaysRemaining,
      warranty_breach: Boolean(r.warranty_breach),
      warranty_parent_code: r.warranty_parent_code || null,
      escrow_status: r.warranty_breach
        ? 'frozen_warranty_breach'
        : r.status === 'verified_resolved'
          ? 'released_under_warranty'
          : 'held_pending_verification',
      verification_score: r.verification_analysis?.verification_score ?? null,
    });

    const acc = vendorMap.get(r.contractor_name) || {
      contractor_name: r.contractor_name,
      cities: new Set<string>(),
      work_orders: 0,
      verified_count: 0,
      active_warranties: 0,
      warranty_breaches: 0,
      total_contract_inr: 0,
      frozen_escrow_inr: 0,
      scores: [],
    };
    acc.cities.add(r.city || 'Bengaluru');
    acc.work_orders += 1;
    if (r.status === 'verified_resolved' || r.status === 'resolved_pending_verification') {
      acc.verified_count += 1;
    }
    if (warrantyDaysRemaining && warrantyDaysRemaining > 0) acc.active_warranties += 1;
    if (r.warranty_breach) {
      acc.warranty_breaches += 1;
      acc.frozen_escrow_inr += r.repair_cost_inr || 0;
    }
    acc.total_contract_inr += r.repair_cost_inr || 0;
    if (r.verification_analysis?.verification_score != null) {
      acc.scores.push(r.verification_analysis.verification_score);
    }
    vendorMap.set(r.contractor_name, acc);
  }

  const contractors = [...vendorMap.values()].map((v) => {
    const avgScore =
      v.scores.length > 0
        ? Number((v.scores.reduce((s, n) => s + n, 0) / v.scores.length).toFixed(1))
        : 84.0;
    const verifyRate = v.work_orders > 0 ? (v.verified_count / v.work_orders) * 100 : 100;
    const reliability = Math.max(
      15,
      Math.min(99, Math.round(avgScore * 0.45 + verifyRate * 0.25 + 30 - v.warranty_breaches * 32))
    );
    return {
      contractor_name: v.contractor_name,
      cities: [...v.cities],
      work_orders: v.work_orders,
      verified_count: v.verified_count,
      active_warranties: v.active_warranties,
      warranty_breaches: v.warranty_breaches,
      total_contract_inr: v.total_contract_inr,
      frozen_escrow_inr: v.frozen_escrow_inr,
      reliability_score: reliability,
      bid_eligibility:
        v.warranty_breaches > 0 || reliability < 60
          ? 'suspended_pending_rectification'
          : reliability < 78
            ? 'probation_watch'
            : 'eligible_tier_1',
    };
  });

  const disputes = (state.contractorDisputes || []).filter(
    (d) => !contractorFilter || d.contractor_name.toLowerCase() === contractorFilter
  );

  return NextResponse.json({
    contractors,
    work_orders: workOrders,
    disputes,
  });
}

export async function POST(req: NextRequest) {
  const rl = await checkRateLimitDistributed({
    key: `contractor-dispute:${getClientIp(req)}`,
    limit: 15,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json({ error: 'Rate limit exceeded' }, { status: 429 });
  }

  const token = extractBearerToken(req);
  const payload = token ? await verifyTokenActive(token) : null;
  if (!payload) {
    return NextResponse.json({ error: 'Sign in required to submit or adjudicate a contractor dispute' }, { status: 401 });
  }

  let body: {
    action?: 'file_dispute' | 'adjudicate';
    report_id?: string;
    reason?: string;
    evidence_note?: string;
    dispute_id?: string;
    decision?: 'upheld_freeze' | 'released';
    resolution_note?: string;
  } = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const state = await loadState(true);
  state.contractorDisputes = state.contractorDisputes || [];
  const now = new Date().toISOString();

  if (body.action === 'adjudicate') {
    if (payload.role !== 'authority') {
      return NextResponse.json({ error: 'Only municipal authorities can adjudicate escrow disputes' }, { status: 403 });
    }
    const dispute = state.contractorDisputes.find((d) => d.id === body.dispute_id);
    if (!dispute) {
      return NextResponse.json({ error: 'Dispute record not found' }, { status: 404 });
    }
    const decision = body.decision === 'released' ? 'released' : 'upheld_freeze';
    dispute.status = decision;
    dispute.resolution_note = String(body.resolution_note || 'Reviewed against before/after photo forensics & utility trench logs.').trim().slice(0, 300);
    dispute.updated_at = now;

    const linkedReport = state.reports.find((r) => r.id === dispute.report_id);
    if (linkedReport && decision === 'released') {
      linkedReport.warranty_breach = false;
    }

    state.events.unshift({
      id: `evt-${crypto.randomUUID().slice(0, 8)}`,
      report_id: dispute.report_id,
      actor_id: payload.sub,
      actor_name: 'Municipal Escrow Adjudicator',
      actor_role: 'authority',
      event_type: 'dispute_adjudicated',
      message: `Dispute ${dispute.id} (${dispute.contractor_name}) marked ${decision.toUpperCase()}.`,
      created_at: now,
    });

    await saveState(state);
    return NextResponse.json({ dispute });
  }

  const report = state.reports.find(
    (r) => r.id === body.report_id || r.ticket_code === body.report_id
  );
  if (!report || !report.contractor_name) {
    return NextResponse.json({ error: 'Contractor work order not found' }, { status: 404 });
  }

  const reason = String(body.reason || '').trim().slice(0, 300);
  const evidenceNote = String(body.evidence_note || '').trim().slice(0, 400);
  if (reason.length < 8) {
    return NextResponse.json({ error: 'Please provide a clear engineering dispute reason (min 8 chars)' }, { status: 400 });
  }

  const newDispute = {
    id: `disp-${crypto.randomUUID().slice(0, 6)}`,
    contractor_name: report.contractor_name,
    report_id: report.id,
    ticket_code: report.ticket_code,
    reason,
    evidence_note: evidenceNote || 'Field utility log & timestamped site photos attached.',
    claimed_amount_inr: report.repair_cost_inr || 35000,
    status: 'pending_review' as const,
    resolution_note: null,
    created_at: now,
    updated_at: now,
  };

  state.contractorDisputes.unshift(newDispute);
  state.events.unshift({
    id: `evt-${crypto.randomUUID().slice(0, 8)}`,
    report_id: report.id,
    actor_id: payload.sub,
    actor_name: report.contractor_name,
    actor_role: payload.role,
    event_type: 'dispute_filed',
    message: `Contractor ${report.contractor_name} filed warranty dispute ${newDispute.id} on ${report.ticket_code}.`,
    created_at: now,
  });

  await saveState(state);
  return NextResponse.json({ dispute: newDispute }, { status: 201 });
}
