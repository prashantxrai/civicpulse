import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { getTelemetrySummaryPg, recordTelemetryPg } from '@/lib/server/pgStore';
import { getRateLimitDriverLabel } from '@/lib/server/rateLimit';
import { getStorageDriverLabel, loadState } from '@/lib/server/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const startedAt = Date.now();
  const state = await loadState();
  const pgSummary = await getTelemetrySummaryPg();
  const latencyMs = Math.max(1, Date.now() - startedAt);

  void recordTelemetryPg({
    id: `tel-${crypto.randomUUID().slice(0, 8)}`,
    route: '/api/telemetry',
    method: 'GET',
    status_code: 200,
    latency_ms: latencyMs,
  });

  return NextResponse.json({
    ok: true,
    storage_driver: getStorageDriverLabel(),
    rate_limit_driver: getRateLimitDriverLabel(),
    cron_schedule: '0 6 * * * (Daily SLA Escalation)',
    cron_secret_configured: Boolean(process.env.CRON_SECRET?.trim()),
    turnstile_enabled: Boolean(
      process.env.TURNSTILE_SECRET_KEY?.trim() && process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim()
    ),
    email_provider: process.env.RESEND_API_KEY?.trim() ? 'resend' : 'postgres-outbox',
    postgres: pgSummary || {
      postgres_connected: false,
      tables: {
        users: state.users.length,
        wards: state.wards.length,
        reports: state.reports.length,
        events: state.events.length,
        media_blobs: 0,
        rate_limit_keys: 0,
        revoked_tokens: 0,
        emails_sent: 0,
        telemetry_samples: 0,
      },
      recent_outbox: [],
    },
    compute_ms: latencyMs,
    server_time: new Date().toISOString(),
  });
}
