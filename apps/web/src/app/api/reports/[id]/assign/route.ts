import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { extractBearerToken, verifyTokenActive } from '@/lib/server/auth';
import { checkRateLimitDistributed, getClientIp } from '@/lib/server/rateLimit';
import { loadState, pushNotification, saveState, stripEmbedding } from '@/lib/server/store';
import { sendWhatsAppStatusPush } from '@/lib/server/whatsapp';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function handleAssign(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const rl = await checkRateLimitDistributed({
    key: `assign:${getClientIp(req)}`,
    limit: 30,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many dispatch requests. Please wait a minute and retry.' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const token = extractBearerToken(req);
  const payload = token ? await verifyTokenActive(token) : null;
  if (!payload || payload.role !== 'authority') {
    return NextResponse.json({ error: 'Authority permissions required' }, { status: 403 });
  }

  const { id } = await context.params;
  const body = await req.json().catch(() => ({}));
  const workerId = String(body.worker_id || '').trim().slice(0, 64);
  const rawSla = Number(body.sla_hours);
  const slaHours = Number.isFinite(rawSla) && rawSla >= 1 && rawSla <= 720 ? rawSla : 24;
  const notes = String(body.notes ?? body.note ?? '').trim().slice(0, 500);

  const state = await loadState(true);
  const report = state.reports.find((r) => r.id === id);
  const worker = state.users.find((u) => u.id === workerId && u.role === 'field_worker');
  const actor = state.users.find((u) => u.id === payload.sub);

  if (!report) return NextResponse.json({ error: 'Report not found' }, { status: 404 });
  if (report.status === 'verified_resolved') {
    return NextResponse.json({ error: 'Closed verified tickets must be reopened first' }, { status: 409 });
  }
  if (!worker) return NextResponse.json({ error: 'Field engineer not found' }, { status: 400 });

  const now = new Date().toISOString();
  report.assigned_worker_id = worker.id;
  report.assigned_worker_name = worker.name;
  report.status = 'assigned';
  report.sla_deadline = new Date(Date.now() + slaHours * 3600 * 1000).toISOString();
  report.updated_at = now;

  state.events.unshift({
    id: `evt-${crypto.randomUUID().slice(0, 8)}`,
    report_id: report.id,
    actor_id: actor?.id || payload.sub,
    actor_name: actor?.name || 'Municipal Authority',
    actor_role: 'authority',
    event_type: 'assigned',
    message: `Assigned to ${worker.name} with ${slaHours}h SLA.${notes ? ` Note: ${notes}` : ''}`,
    created_at: now,
  });

  await pushNotification(state, {
    user_id: worker.id,
    report_id: report.id,
    title: `Assigned · ${report.ticket_code}`,
    body: `${report.title} (${report.ward_name}) · ${slaHours}h SLA`,
  });

  await pushNotification(state, {
    user_id: report.reporter_id,
    report_id: report.id,
    title: `Crew Dispatched · ${report.ticket_code}`,
    body: `${worker.name} has been assigned to resolve your report in ${report.ward_name}.`,
  });

  const reporter = state.users.find((u) => u.id === report.reporter_id);
  void sendWhatsAppStatusPush({
    toPhone: reporter?.phone,
    ticketCode: report.ticket_code,
    title: report.title,
    status: report.status,
    reportUrl: `https://civicpulse-virid-six.vercel.app/reports/${report.id}`,
  });

  await saveState(state);
  return NextResponse.json({ report: stripEmbedding(report) });
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  return handleAssign(req, context);
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  return handleAssign(req, context);
}
