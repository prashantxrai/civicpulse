import { NextResponse } from 'next/server';
import { CITIES } from '@/lib/cities';
import { isGeminiEnabled } from '@/lib/server/ai';
import { detectHotspots } from '@/lib/server/gis';
import { isWebPushEnabled } from '@/lib/server/push';
import { getRateLimitDriverLabel, isDistributedRateLimitEnabled } from '@/lib/server/rateLimit';
import { getStorageDriverLabel, loadState, stripEmbedding } from '@/lib/server/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const startedAt = Date.now();
  const state = await loadState();
  const cleanReports = state.reports.map(stripEmbedding);
  const hotspots = detectHotspots(cleanReports);

  const reportById = new Map(cleanReports.map((r) => [r.id, r]));
  const recentEvents = state.events.slice(0, 12).map((evt) => {
    const rep = reportById.get(evt.report_id);
    return {
      id: evt.id,
      report_id: evt.report_id,
      ticket_code: rep?.ticket_code || evt.report_id,
      ward_name: rep?.ward_name || 'Municipal Ward',
      city: rep?.city || 'Bengaluru',
      actor_name: evt.actor_name,
      actor_role: evt.actor_role,
      event_type: evt.event_type,
      message: evt.message,
      created_at: evt.created_at,
    };
  });

  const pipeline = {
    intake_open: cleanReports.filter((r) => ['reported', 'triaged', 'reopened'].includes(r.status)).length,
    dispatched_active: cleanReports.filter((r) => ['assigned', 'in_progress'].includes(r.status)).length,
    pending_verification: cleanReports.filter((r) => r.status === 'resolved_pending_verification').length,
    verified_resolved: cleanReports.filter((r) => r.status === 'verified_resolved').length,
  };

  const computeMs = Math.max(1, Date.now() - startedAt);

  return NextResponse.json(
    {
      ok: true,
      project: {
        name: 'CivicPulse',
        edition: 'Production Municipal Cloud v3',
        creator: 'Prashant Rai',
        role: 'CSE Engineer',
        stack: [
          'Next.js 15 App Router',
          'Neon Serverless PostgreSQL',
          'Gemini Vision + 64-dim Embeddings',
          'GeoJSON Polygon & DBSCAN GIS',
          'SHA-256 Hash-Chained Audit Ledger',
          'HMAC-SHA256 JWT + Scrypt RBAC',
        ],
      },
      subsystems: {
        vision_ai: {
          status: 'online',
          engine: isGeminiEnabled()
            ? 'Gemini 3.5 Flash Lite Vision + Edge CV v2'
            : 'Edge CV v2 + 64-dim Cosine Embeddings',
          gemini_enabled: isGeminiEnabled(),
          endpoint: '/api/reports/analyze',
        },
        spatial_gis: {
          status: 'online',
          cities: CITIES.length,
          wards: state.wards.length,
          hotspots: hotspots.length,
          endpoint: '/api/gis/analytics?city=all',
        },
        encrypted_store: {
          status: 'online',
          driver:
            getStorageDriverLabel() === 'postgresql-postgis'
              ? 'Neon PostgreSQL Relational + AES-256-GCM'
              : getStorageDriverLabel() === 'vercel-blob'
                ? 'Vercel Blob (AES-256-GCM)'
                : 'Local JSON (AES-256-GCM)',
          schema_version: state.version,
          reports: cleanReports.length,
          events: state.events.length,
        },
        security_rbac: {
          status: 'online',
          auth: 'HttpOnly Cookie + HS256 JWT + JTI Revocation + TOTP 2FA',
          headers: `CSP · HSTS · COOP · ${
            getRateLimitDriverLabel() === 'upstash-redis'
              ? 'Redis Rate-Limited'
              : getRateLimitDriverLabel() === 'postgresql-distributed'
                ? 'PostgreSQL Distributed Rate-Limited'
                : 'Rate-Limited'
          }`,
          demo_switching: process.env.DISABLE_DEMO_LOGIN !== 'true',
          strict_distributed_rl: isDistributedRateLimitEnabled(),
        },
        whatsapp_webhook: {
          status: 'online',
          mode: process.env.WHATSAPP_APP_SECRET ? 'cloud_api_hmac' : 'sandbox_preview',
          endpoint: '/api/webhooks/whatsapp',
        },
        realtime_alerts: {
          status: 'online',
          web_push_enabled: isWebPushEnabled(),
          subscriptions: state.pushSubscriptions.length,
          notifications: state.notifications.length,
          sse_endpoint: '/api/notifications/stream',
        },
      },
      pipeline,
      recent_events: recentEvents,
      compute_ms: computeMs,
      server_time: new Date().toISOString(),
    },
    { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate, private' } }
  );
}
