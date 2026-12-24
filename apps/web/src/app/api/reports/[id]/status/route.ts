import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { extractBearerToken, verifyTokenActive } from '@/lib/server/auth';
import { checkRateLimitDistributed, getClientIp } from '@/lib/server/rateLimit';
import { loadState, pushNotification, saveState, stripEmbedding } from '@/lib/server/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const rl = await checkRateLimitDistributed({
    key: `status:${getClientIp(req)}`,
    limit: 30,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many status updates. Please wait a minute and retry.' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const token = extractBearerToken(req);
  const payload = token ? await verifyTokenActive(token) : null;
  if (!payload || (payload.role !== 'field_worker' && payload.role !== 'authority')) {
    return NextResponse.json({ error: 'Field or authority access required' }, { status: 403 });
  }

  const { id } = await context.params;
  const body = await req.json().catch(() => ({}));
  const nextStatus = body.status;
  const notes = String(body.notes ?? body.note ?? '').trim().slice(0, 500);

  const allowed = ['reported', 'triaged', 'assigned', 'in_progress', 'reopened'];
  if (!allowed.includes(nextStatus)) {
    return NextResponse.json({ error: 'Invalid status transition' }, { status: 400 });
  }

  const state = await loadState(true);
  const report = state.reports.find((r) => r.id === id);
  const actor = state.users.find((u) => u.id === payload.sub);
  if (!report) return NextResponse.json({ error: 'Report not found' }, { status: 404 });
  if (report.status === 'verified_resolved' && nextStatus !== 'reopened') {
    return NextResponse.json({ error: 'Ticket is already verified closed' }, { status: 409 });
  }

  const now = new Date().toISOString();
  report.status = nextStatus;
  report.updated_at = now;

  state.events.unshift({
    id: `evt-${crypto.randomUUID().slice(0, 8)}`,
    report_id: report.id,
    actor_id: actor?.id || payload.sub,
    actor_name: actor?.name || 'Field Engineer',
    actor_role: payload.role,
    event_type: 'status_change',
    message: notes || `Updated ticket status to ${nextStatus.replace(/_/g, ' ')}.`,
    created_at: now,
  });

  await pushNotification(state, {
    user_id: report.reporter_id,
    report_id: report.id,
    title: `Progress Update · ${report.ticket_code}`,
    body: `${actor?.name || 'Field crew'} marked your ticket "${nextStatus.replace(/_/g, ' ')}".`,
  });

  await saveState(state);
  return NextResponse.json({ report: stripEmbedding(report) });
}
