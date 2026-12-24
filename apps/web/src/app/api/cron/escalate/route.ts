import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { extractBearerToken, verifyTokenActive } from '@/lib/server/auth';
import { dispatchTransactionalEmail } from '@/lib/server/email';
import { isPostgresConfigured, recordTelemetryPg } from '@/lib/server/pgStore';
import { loadState, pushNotification, saveState } from '@/lib/server/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Auto-Escalating SLA "Smart Notice" sweep.
 * Safe to invoke via Vercel Cron or authenticated authority button.
 */
async function runEscalationSweep(req: NextRequest) {
  const cronSecret = process.env.CRON_SECRET?.trim();
  const authHeader = req.headers.get('authorization');
  const isCronAuthorized = Boolean(cronSecret && authHeader === `Bearer ${cronSecret}`);

  if (!isCronAuthorized) {
    const token = extractBearerToken(req);
    const payload = token ? await verifyTokenActive(token) : null;
    if (!payload || payload.role !== 'authority') {
      return NextResponse.json(
        { error: 'Authority session or CRON_SECRET required to trigger SLA escalation' },
        { status: 403 }
      );
    }
  }

  const startedAt = Date.now();
  const state = await loadState(true);
  const nowMs = Date.now();
  const escalated: Array<{ id: string; ticket_code: string; tier: 'warning_75' | 'breached_100'; ward_name: string }> = [];

  for (const r of state.reports) {
    if (['verified_resolved', 'resolved_pending_verification'].includes(r.status)) continue;
    if (!r.sla_deadline) continue;
    const deadlineMs = Date.parse(r.sla_deadline);
    const createdMs = Date.parse(r.created_at);
    if (!Number.isFinite(deadlineMs) || !Number.isFinite(createdMs)) continue;

    const totalWindow = Math.max(3600_000, deadlineMs - createdMs);
    const elapsedPct = ((nowMs - createdMs) / totalWindow) * 100;

    if (nowMs > deadlineMs) {
      escalated.push({ id: r.id, ticket_code: r.ticket_code, tier: 'breached_100', ward_name: r.ward_name });
      const alreadyLogged = state.events.some(
        (e) => e.report_id === r.id && e.event_type === 'sla_escalated' && Date.now() - Date.parse(e.created_at) < 3600_000
      );
      if (!alreadyLogged) {
        state.events.unshift({
          id: `evt-${crypto.randomUUID().slice(0, 8)}`,
          report_id: r.id,
          actor_id: null,
          actor_name: 'CivicPulse SLA Engine',
          actor_role: 'system',
          event_type: 'sla_escalated',
          message: `SLA breached (100% elapsed). Escalated to Ward Department Head for ${r.ward_name}.`,
          created_at: new Date().toISOString(),
        });
        for (const authUser of state.users.filter((u) => u.role === 'authority')) {
          await pushNotification(state, {
            user_id: authUser.id,
            report_id: r.id,
            title: `SLA Breached · ${r.ticket_code}`,
            body: `${r.ward_name} ticket exceeded SLA deadline and was auto-escalated.`,
          });
          void dispatchTransactionalEmail({
            to: authUser.email,
            subject: `[CivicPulse SLA Breach] ${r.ticket_code} (${r.ward_name})`,
            text: `Critical SLA escalation notice: Ticket ${r.ticket_code} in ${r.ward_name} (${r.city || 'Bengaluru'}) exceeded its response deadline and was auto-escalated.`,
          });
        }
      }
    } else if (elapsedPct >= 75) {
      escalated.push({ id: r.id, ticket_code: r.ticket_code, tier: 'warning_75', ward_name: r.ward_name });
    }
  }

  if (!isPostgresConfigured()) {
    state.events = state.events.slice(0, 400);
  }
  await saveState(state);

  void recordTelemetryPg({
    id: `tel-${crypto.randomUUID().slice(0, 8)}`,
    route: '/api/cron/escalate',
    method: req.method,
    status_code: 200,
    latency_ms: Math.max(1, Date.now() - startedAt),
  });

  return NextResponse.json({
    ok: true,
    checked_at: new Date().toISOString(),
    warnings_75_pct: escalated.filter((e) => e.tier === 'warning_75').length,
    breached_100_pct: escalated.filter((e) => e.tier === 'breached_100').length,
    escalated,
  });
}

export async function GET(req: NextRequest) {
  return runEscalationSweep(req);
}

export async function POST(req: NextRequest) {
  return runEscalationSweep(req);
}
