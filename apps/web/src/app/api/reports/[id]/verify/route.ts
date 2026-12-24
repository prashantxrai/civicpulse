import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { extractBearerToken, verifyTokenActive } from '@/lib/server/auth';
import { checkRateLimitDistributed, getClientIp } from '@/lib/server/rateLimit';
import { loadState, pushNotification, saveState, stripEmbedding } from '@/lib/server/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const rl = await checkRateLimitDistributed({
    key: `verify:${getClientIp(req)}`,
    limit: 20,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many verification requests. Please wait a minute and retry.' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const token = extractBearerToken(req);
  const payload = token ? await verifyTokenActive(token) : null;
  if (!payload) {
    return NextResponse.json({ error: 'Sign in required to verify resolution' }, { status: 401 });
  }

  const { id } = await context.params;
  const body = await req.json().catch(() => ({}));
  const decisionRaw = body.confirmed ?? body.approved;
  if (typeof decisionRaw !== 'boolean') {
    return NextResponse.json(
      { error: 'Missing boolean confirmed/approved decision' },
      { status: 400 }
    );
  }
  const confirmed = decisionRaw;
  const feedback = String(body.feedback || '').trim().slice(0, 500);

  const state = await loadState(true);
  const report = state.reports.find((r) => r.id === id);
  const actor = state.users.find((u) => u.id === payload.sub);
  if (!report) return NextResponse.json({ error: 'Report not found' }, { status: 404 });

  if (report.reporter_id !== payload.sub && payload.role !== 'authority') {
    return NextResponse.json(
      { error: 'Only the original reporter or a municipal authority can verify resolution' },
      { status: 403 }
    );
  }

  // Prevent score farming and invalid transitions on unfixed or already-verified tickets
  if (report.status === 'verified_resolved' && confirmed) {
    return NextResponse.json(
      { error: 'This ticket is already verified resolved.' },
      { status: 409 }
    );
  }
  if (
    report.status !== 'resolved_pending_verification' &&
    !(report.status === 'verified_resolved' && !confirmed)
  ) {
    return NextResponse.json(
      { error: 'Ticket is not awaiting citizen verification.' },
      { status: 409 }
    );
  }

  const now = new Date().toISOString();
  const wasAlreadyVerified = report.citizen_verified === true;
  report.citizen_verified = confirmed;
  report.citizen_feedback =
    feedback || (confirmed ? 'Confirmed resolved by citizen.' : 'Reopened by citizen.');
  report.status = confirmed ? 'verified_resolved' : 'reopened';
  report.updated_at = now;

  if (actor && confirmed && !wasAlreadyVerified) actor.civic_score += 20;

  state.events.unshift({
    id: `evt-${crypto.randomUUID().slice(0, 8)}`,
    report_id: report.id,
    actor_id: actor?.id || payload.sub,
    actor_name: actor?.name || 'Citizen',
    actor_role: payload.role,
    event_type: confirmed ? 'verified' : 'reopened',
    message: confirmed
      ? `Citizen confirmed resolution.${feedback ? ` Feedback: "${feedback}"` : ''}`
      : `Citizen reopened ticket.${feedback ? ` Reason: "${feedback}"` : ''}`,
    created_at: now,
  });

  if (report.assigned_worker_id) {
    await pushNotification(state, {
      user_id: report.assigned_worker_id,
      report_id: report.id,
      title: confirmed ? `Verified Closed · ${report.ticket_code}` : `Reopened · ${report.ticket_code}`,
      body: confirmed
        ? `Citizen confirmed your repair in ${report.ward_name}.`
        : `Citizen reopened ${report.ticket_code}: ${report.citizen_feedback}`,
    });
  }

  await saveState(state);
  return NextResponse.json({ report: stripEmbedding(report) });
}
