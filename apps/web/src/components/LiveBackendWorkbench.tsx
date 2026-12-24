'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowRight,
  Bell,
  CheckCircle2,
  Cpu,
  Database,
  Globe2,
  MessageSquare,
  Play,
  RefreshCw,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { apiFetch, formatRelativeTime } from '@/lib/api';
import { WhatsAppQrCard } from '@/components/WhatsAppQrCard';

interface SystemStatusPayload {
  ok: boolean;
  project: {
    name: string;
    edition: string;
    creator: string;
    role: string;
    stack: string[];
  };
  subsystems: {
    vision_ai: { status: string; engine: string; gemini_enabled: boolean; endpoint: string };
    spatial_gis: { status: string; cities: number; wards: number; hotspots: number; endpoint: string };
    encrypted_store: {
      status: string;
      driver: string;
      schema_version: number;
      reports: number;
      events: number;
    };
    security_rbac: { status: string; auth: string; headers: string; demo_switching: boolean };
    whatsapp_webhook: { status: string; mode: string; endpoint: string };
    realtime_alerts: {
      status: string;
      web_push_enabled: boolean;
      subscriptions: number;
      notifications: number;
      sse_endpoint: string;
    };
  };
  pipeline: {
    intake_open: number;
    dispatched_active: number;
    pending_verification: number;
    verified_resolved: number;
  };
  recent_events: Array<{
    id: string;
    report_id: string;
    ticket_code: string;
    ward_name: string;
    city: string;
    actor_name: string;
    actor_role: string;
    event_type: string;
    message: string;
    created_at: string;
  }>;
  compute_ms: number;
  server_time: string;
}

interface ProbeLog {
  id: string;
  label: string;
  endpoint: string;
  status: 'ok' | 'error';
  httpCode: number;
  latencyMs: number;
  summary: string;
  timestamp: string;
}

export function LiveBackendWorkbench() {
  const [status, setStatus] = useState<SystemStatusPayload | null>(null);
  const [rttMs, setRttMs] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [runningSuite, setRunningSuite] = useState(false);
  const [activeProbe, setActiveProbe] = useState<string | null>(null);
  const [logs, setLogs] = useState<ProbeLog[]>([]);

  const pushLog = useCallback((entry: Omit<ProbeLog, 'id' | 'timestamp'>) => {
    setLogs((prev) => [
      {
        ...entry,
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toLocaleTimeString('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
      },
      ...prev.slice(0, 9),
    ]);
  }, []);

  const loadStatus = useCallback(async (recordLog = false) => {
    setLoading(true);
    const t0 = performance.now();
    try {
      const data = await apiFetch<SystemStatusPayload>('/api/system/status');
      const ms = Math.round(performance.now() - t0);
      setStatus(data);
      setRttMs(ms);
      if (recordLog) {
        pushLog({
          label: 'System Telemetry',
          endpoint: 'GET /api/system/status',
          status: 'ok',
          httpCode: 200,
          latencyMs: ms,
          summary: `${data.subsystems.encrypted_store.reports} reports · ${data.subsystems.spatial_gis.hotspots} DBSCAN clusters · ${data.subsystems.encrypted_store.driver}`,
        });
      }
    } catch (err) {
      if (recordLog) {
        pushLog({
          label: 'System Telemetry',
          endpoint: 'GET /api/system/status',
          status: 'error',
          httpCode: 500,
          latencyMs: Math.round(performance.now() - t0),
          summary: err instanceof Error ? err.message : 'Status check failed',
        });
      }
    } finally {
      setLoading(false);
    }
  }, [pushLog]);

  useEffect(() => {
    void loadStatus(false);
  }, [loadStatus]);

  const runVisionProbe = useCallback(async () => {
    setActiveProbe('vision');
    const t0 = performance.now();
    try {
      const fd = new FormData();
      fd.append('title', 'Deep water-filled pothole near Indiranagar Metro');
      fd.append('description', 'Two-wheelers skidding across flooded asphalt crater during peak traffic.');
      fd.append('lat', '12.9789');
      fd.append('lng', '77.6411');
      const res = await fetch('/api/reports/analyze', { method: 'POST', body: fd, cache: 'no-store' });
      const data = await res.json();
      const ms = Math.round(performance.now() - t0);
      pushLog({
        label: 'Vision AI Triage',
        endpoint: 'POST /api/reports/analyze',
        status: res.ok ? 'ok' : 'error',
        httpCode: res.status,
        latencyMs: ms,
        summary: res.ok
          ? `${data.analysis?.category_label} · Urgency ${data.analysis?.urgency_score}/100 · ${data.duplicates?.length ?? 0} duplicate match(es)`
          : data.error || 'Triage error',
      });
    } catch (err) {
      pushLog({
        label: 'Vision AI Triage',
        endpoint: 'POST /api/reports/analyze',
        status: 'error',
        httpCode: 0,
        latencyMs: Math.round(performance.now() - t0),
        summary: err instanceof Error ? err.message : 'Network error',
      });
    } finally {
      setActiveProbe(null);
    }
  }, [pushLog]);

  const runGisProbe = useCallback(async () => {
    setActiveProbe('gis');
    const t0 = performance.now();
    try {
      const res = await fetch('/api/gis/analytics?city=all', { cache: 'no-store' });
      const data = await res.json();
      const ms = Math.round(performance.now() - t0);
      pushLog({
        label: 'DBSCAN GIS Engine',
        endpoint: 'GET /api/gis/analytics?city=all',
        status: res.ok ? 'ok' : 'error',
        httpCode: res.status,
        latencyMs: ms,
        summary: res.ok
          ? `${data.cities_active} cities · ${data.summary?.total_reports} tickets · ${data.hotspots?.length} clusters · ₹${(data.roi?.truck_rolls_saved_inr ?? 0).toLocaleString('en-IN')} saved`
          : data.error || 'GIS error',
      });
    } finally {
      setActiveProbe(null);
    }
  }, [pushLog]);

  const runWhatsappProbe = useCallback(async () => {
    setActiveProbe('whatsapp');
    const t0 = performance.now();
    try {
      const res = await fetch('/api/webhooks/whatsapp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({
          entry: [
            {
              changes: [
                {
                  value: {
                    messages: [
                      {
                        from: '919845011223',
                        type: 'text',
                        text: { body: 'Repeat pothole near Kothrud Paud Road Pune after monsoon rain.' },
                        location: { latitude: 18.5082, longitude: 73.8065 },
                      },
                    ],
                  },
                },
              ],
            },
          ],
        }),
      });
      const data = await res.json();
      const ms = Math.round(performance.now() - t0);
      pushLog({
        label: 'WhatsApp Bot Webhook',
        endpoint: 'POST /api/webhooks/whatsapp',
        status: res.ok ? 'ok' : 'error',
        httpCode: res.status,
        latencyMs: ms,
        summary: res.ok
          ? `Routed to ${data.ward?.name}, ${data.ward?.city} · Urgency ${data.triage?.urgency_score}/100 (${data.mode})`
          : data.error || 'Webhook error',
      });
    } finally {
      setActiveProbe(null);
    }
  }, [pushLog]);

  const runSecurityProbe = useCallback(async () => {
    setActiveProbe('security');
    const t0 = performance.now();
    try {
      const res = await fetch('/api/auth/workers', { cache: 'no-store' });
      const data = await res.json();
      const ms = Math.round(performance.now() - t0);
      const piiRedacted =
        Array.isArray(data.workers) &&
        data.workers.every((w: Record<string, unknown>) => w.email === undefined && w.phone === undefined);
      pushLog({
        label: 'Security & PII Guard',
        endpoint: 'GET /api/auth/workers (unauth)',
        status: res.ok && piiRedacted ? 'ok' : 'error',
        httpCode: res.status,
        latencyMs: ms,
        summary: piiRedacted
          ? `PASS · ${data.workers.length} engineers returned with email/phone PII strictly redacted`
          : 'Check PII redaction policy',
      });
    } finally {
      setActiveProbe(null);
    }
  }, [pushLog]);

  const runFullStackCheck = async () => {
    if (runningSuite) return;
    setRunningSuite(true);
    try {
      await loadStatus(true);
      await runGisProbe();
      await runVisionProbe();
      await runWhatsappProbe();
      await runSecurityProbe();
    } finally {
      setRunningSuite(false);
    }
  };

  const subs = status?.subsystems;
  const pipe = status?.pipeline;

  return (
    <section
      id="live-workbench"
      aria-label="Live Full-Stack Backend Workbench"
      className="mx-auto max-w-[1440px] scroll-mt-20 space-y-6 pt-4 pb-6"
    >
      {/* Header Bar */}
      <div className="vg-panel flex flex-col justify-between gap-4 p-6 lg:flex-row lg:items-end">
        <div>
          <div className="inline-flex flex-wrap items-center gap-2 rounded-2xl border border-emerald-600/25 bg-emerald-50 px-3 py-1.5 font-mono text-[10px] font-semibold uppercase leading-relaxed tracking-[0.16em] text-emerald-800 sm:rounded-full sm:py-1">
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-600 shadow-[0_0_8px_#059669]" />
            Production PostgreSQL Cloud · Engineered by Prashant Rai, CSE Engineer
          </div>
          <h2 className="mt-3 font-display text-2xl font-bold uppercase text-slate-950 sm:text-3xl">
            Cloud <span className="text-[#0b2b26]">Infrastructure</span> &amp; Telemetry
          </h2>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-600">
            Backed by permanent Neon PostgreSQL relational tables and binary media storage—run live
            service diagnostics across Vision AI, GeoJSON Polygon GIS, SHA-256 audit chains, and
            RBAC security.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={runningSuite}
            onClick={runFullStackCheck}
            className="vg-btn-primary text-xs"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            {runningSuite ? 'Running Live Probes…' : 'Run Live Full-Stack Check'}
          </button>
          <button
            type="button"
            disabled={activeProbe !== null}
            onClick={async () => {
              setActiveProbe('telemetry');
              const t0 = performance.now();
              try {
                const res = await fetch('/api/telemetry', { cache: 'no-store' });
                const data = await res.json();
                pushLog({
                  label: 'SQL & Cron Telemetry',
                  endpoint: 'GET /api/telemetry',
                  status: res.ok ? 'ok' : 'error',
                  httpCode: res.status,
                  latencyMs: Math.round(performance.now() - t0),
                  summary: res.ok
                    ? `Rate Limiter: ${data.rate_limit_driver} · Cron: ${data.cron_schedule} · SQL Media Blobs: ${data.postgres?.tables?.media_blobs ?? 0} · Revoked JTI: ${data.postgres?.tables?.revoked_tokens ?? 0}`
                    : 'Telemetry fetch failed',
                });
              } finally {
                setActiveProbe(null);
              }
            }}
            className="vg-btn-glass min-h-9 px-4 text-xs"
          >
            {activeProbe === 'telemetry' ? 'Querying…' : 'SQL Telemetry'}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => loadStatus(true)}
            className="vg-btn-glass min-h-9 px-4 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            {rttMs != null ? `Synced · ${rttMs}ms` : 'Refresh'}
          </button>
        </div>
      </div>

      {/* 6 Live Backend Subsystem Cards (#08 Botanical Spruce Decks) */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {/* 1. Vision AI */}
        <div className="spruce-deck flex flex-col justify-between gap-4 p-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-xs font-semibold text-white">
                <Cpu className="h-4 w-4 text-[#22d3ee]" />
                Vision AI &amp; Embeddings
              </span>
              <span className="rounded-full bg-emerald-400/20 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
                ONLINE
              </span>
            </div>
            <p className="mt-2 font-mono text-xs text-[#22d3ee]">
              {subs?.vision_ai.engine || 'Loading engine…'}
            </p>
            <p className="mt-1 text-xs text-emerald-100/70">
              Multimodal hazard classification, severity scoring &amp; 64-dim cosine duplicate radar.
            </p>
          </div>
          <div className="flex items-center justify-between border-t border-white/12 pt-3">
            <span className="font-mono text-[11px] text-emerald-100/55">POST /api/reports/analyze</span>
            <button
              type="button"
              disabled={activeProbe !== null}
              onClick={runVisionProbe}
              className="cursor-pointer rounded-full border border-[#22d3ee]/40 bg-[#22d3ee]/15 px-3 py-1 text-[11px] font-semibold text-[#22d3ee] transition hover:bg-[#22d3ee]/25"
            >
              {activeProbe === 'vision' ? 'Testing…' : 'Ping AI'}
            </button>
          </div>
        </div>

        {/* 2. Spatial GIS */}
        <div className="spruce-deck flex flex-col justify-between gap-4 p-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-xs font-semibold text-white">
                <Globe2 className="h-4 w-4 text-[#22d3ee]" />
                Spatial GIS &amp; DBSCAN
              </span>
              <span className="rounded-full bg-emerald-400/20 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
                {subs ? `${subs.spatial_gis.cities} CITIES` : 'LIVE'}
              </span>
            </div>
            <p className="mt-2 font-mono text-xs text-[#22d3ee]">
              {subs
                ? `${subs.spatial_gis.wards} Wards · ${subs.spatial_gis.hotspots} Active Hotspot Clusters`
                : 'Computing clusters…'}
            </p>
            <p className="mt-1 text-xs text-emerald-100/70">
              Haversine ward geo-fencing, density hotspot clustering &amp; 45m warranty breach detection.
            </p>
          </div>
          <div className="flex items-center justify-between border-t border-white/12 pt-3">
            <span className="font-mono text-[11px] text-emerald-100/55">GET /api/gis/analytics</span>
            <button
              type="button"
              disabled={activeProbe !== null}
              onClick={runGisProbe}
              className="cursor-pointer rounded-full border border-[#22d3ee]/40 bg-[#22d3ee]/15 px-3 py-1 text-[11px] font-semibold text-[#22d3ee] transition hover:bg-[#22d3ee]/25"
            >
              {activeProbe === 'gis' ? 'Scanning…' : 'Run DBSCAN'}
            </button>
          </div>
        </div>

        {/* 3. PostgreSQL Cloud Database */}
        <div className="spruce-deck flex flex-col justify-between gap-4 p-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-xs font-semibold text-white">
                <Database className="h-4 w-4 text-[#22d3ee]" />
                PostgreSQL Cloud Database
              </span>
              <span className="rounded-full bg-emerald-400/20 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
                PERSISTENT SQL
              </span>
            </div>
            <p className="mt-2 font-mono text-xs text-[#22d3ee]">
              {subs?.encrypted_store.driver || 'Encrypted Snapshot Store'}
            </p>
            <p className="mt-1 text-xs text-emerald-100/70">
              {subs
                ? `${subs.encrypted_store.reports} persisted tickets · ${subs.encrypted_store.events} immutable audit events (v${subs.encrypted_store.schema_version}).`
                : 'Persisted across serverless functions.'}
            </p>
          </div>
          <div className="flex items-center justify-between border-t border-white/12 pt-3">
            <span className="font-mono text-[11px] text-emerald-100/55">GET /api/health</span>
            <a
              href="/api/health"
              target="_blank"
              rel="noreferrer"
              className="rounded-full border border-[#22d3ee]/40 bg-[#22d3ee]/15 px-3 py-1 text-[11px] font-semibold text-[#22d3ee] transition hover:bg-[#22d3ee]/25"
            >
              Open JSON ↗
            </a>
          </div>
        </div>

        {/* 4. WhatsApp Cloud Webhook */}
        <div className="spruce-deck flex flex-col justify-between gap-4 p-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-xs font-semibold text-white">
                <MessageSquare className="h-4 w-4 text-emerald-400" />
                WhatsApp Cloud Webhook
              </span>
              <span className="rounded-full bg-emerald-400/20 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
                {subs?.whatsapp_webhook.mode === 'cloud_api_hmac' ? 'HMAC LIVE' : 'SANDBOX'}
              </span>
            </div>
            <p className="mt-2 font-mono text-xs text-[#22d3ee]">
              Meta Cloud API v21 · X-Hub-Signature-256
            </p>
            <p className="mt-1 text-xs text-emerald-100/70">
              Zero-install citizen intake with instant city/ward matching and duplicate suppression.
            </p>
          </div>
          <div className="flex items-center justify-between border-t border-white/12 pt-3">
            <span className="font-mono text-[11px] text-emerald-100/55">POST /api/webhooks/whatsapp</span>
            <button
              type="button"
              disabled={activeProbe !== null}
              onClick={runWhatsappProbe}
              className="cursor-pointer rounded-full border border-[#22d3ee]/40 bg-[#22d3ee]/15 px-3 py-1 text-[11px] font-semibold text-[#22d3ee] transition hover:bg-[#22d3ee]/25"
            >
              {activeProbe === 'whatsapp' ? 'Sending…' : 'Fire Test'}
            </button>
          </div>
        </div>

        {/* 5. Security, JWT & RBAC */}
        <div className="spruce-deck flex flex-col justify-between gap-4 p-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-xs font-semibold text-white">
                <ShieldCheck className="h-4 w-4 text-[#ff6b2b]" />
                Auth, RBAC &amp; Hardening
              </span>
              <span className="rounded-full bg-emerald-400/20 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
                VERIFIED
              </span>
            </div>
            <p className="mt-2 font-mono text-xs text-[#22d3ee]">
              {subs?.security_rbac.auth || 'HS256 JWT + scrypt'}
            </p>
            <p className="mt-1 text-xs text-emerald-100/70">
              {subs?.security_rbac.headers || 'CSP · HSTS · COOP · Rate-Limited'} · Staff PII
              redacted from public routes.
            </p>
          </div>
          <div className="flex items-center justify-between border-t border-white/12 pt-3">
            <span className="font-mono text-[11px] text-emerald-100/55">PII &amp; RBAC Guard</span>
            <button
              type="button"
              disabled={activeProbe !== null}
              onClick={runSecurityProbe}
              className="cursor-pointer rounded-full border border-[#22d3ee]/40 bg-[#22d3ee]/15 px-3 py-1 text-[11px] font-semibold text-[#22d3ee] transition hover:bg-[#22d3ee]/25"
            >
              {activeProbe === 'security' ? 'Auditing…' : 'Verify Guard'}
            </button>
          </div>
        </div>

        {/* 6. Web Push & Real-Time SSE */}
        <div className="spruce-deck flex flex-col justify-between gap-4 p-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-xs font-semibold text-white">
                <Bell className="h-4 w-4 text-[#ff6b2b]" />
                Web Push &amp; SSE Stream
              </span>
              <span className="rounded-full bg-emerald-400/20 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
                {subs?.realtime_alerts.web_push_enabled ? 'VAPID READY' : 'SSE ACTIVE'}
              </span>
            </div>
            <p className="mt-2 font-mono text-xs text-[#22d3ee]">
              {subs
                ? `${subs.realtime_alerts.notifications} Role Alerts · ${subs.realtime_alerts.subscriptions} Push Devices`
                : 'Real-time dispatch notifications'}
            </p>
            <p className="mt-1 text-xs text-emerald-100/70">
              Instant notifications across Citizen, Authority, and Field Crew roles as tickets advance.
            </p>
          </div>
          <div className="flex items-center justify-between border-t border-white/12 pt-3">
            <span className="font-mono text-[11px] text-emerald-100/55">/api/notifications/stream</span>
            <Link
              href="/field"
              className="rounded-full border border-[#22d3ee]/40 bg-[#22d3ee]/15 px-3 py-1 text-[11px] font-semibold text-[#22d3ee] transition hover:bg-[#22d3ee]/25"
            >
              Field Queue →
            </Link>
          </div>
        </div>
      </div>

      {/* Interactive 4-Step End-to-End Live Pipeline Bar */}
      <div className="spruce-deck space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#22d3ee]">
            Try the Live End-to-End Backend Lifecycle
          </span>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/scorecard"
              className="font-mono text-[11px] font-semibold text-emerald-300 hover:underline"
            >
              Public Ward Scorecard →
            </Link>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {[
            {
              step: '01',
              title: 'Citizen Report + AI',
              count: pipe?.intake_open ?? 0,
              countLabel: 'open in triage',
              href: '/report',
              cta: 'Submit Issue',
            },
            {
              step: '02',
              title: 'Authority Dispatch',
              count: pipe?.dispatched_active ?? 0,
              countLabel: 'active crew orders',
              href: '/dashboard',
              cta: 'Assign Crew',
            },
            {
              step: '03',
              title: 'Field After-Photo AI',
              count: pipe?.pending_verification ?? 0,
              countLabel: 'awaiting sign-off',
              href: '/field',
              cta: 'Upload Proof',
            },
            {
              step: '04',
              title: 'Citizen Proof Slider',
              count: pipe?.verified_resolved ?? 0,
              countLabel: 'verified closed',
              href: '/reports/rep-1009',
              cta: 'Inspect Slider',
            },
          ].map((stage) => (
            <Link
              key={stage.step}
              href={stage.href}
              className="oled-screen group flex flex-col justify-between p-4 transition hover:border-[#22d3ee]/60"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] text-[#22d3ee]">STEP {stage.step}</span>
                  <span className="font-mono text-lg font-bold text-white">{stage.count}</span>
                </div>
                <p className="mt-1 text-sm font-semibold text-white">{stage.title}</p>
                <p className="text-[11px] text-slate-400">{stage.countLabel}</p>
              </div>
              <span className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-[#ff6b2b] transition-transform group-hover:translate-x-0.5">
                {stage.cta} <ArrowRight className="h-3.5 w-3.5" />
              </span>
            </Link>
          ))}

          <WhatsAppQrCard compact />
        </div>
      </div>

      {/* Lower Split: Live API Diagnostic Console + Live Backend Audit Event Stream */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: Live API Console */}
        <div className="spruce-deck flex flex-col overflow-hidden lg:col-span-6">
          <div className="flex items-center justify-between border-b border-white/12 px-5 py-3.5">
            <span className="inline-flex items-center gap-2 font-mono text-xs font-semibold text-white">
              <Terminal className="h-4 w-4 text-[#22d3ee]" />
              Live API Execution Log
            </span>
            <span className="font-mono text-[10px] text-emerald-100/60">
              {logs.length > 0 ? `${logs.length} live probes recorded` : 'Click any probe above'}
            </span>
          </div>
          <div className="vg-scroll max-h-72 flex-1 space-y-2 overflow-y-auto bg-[#071513] p-4 font-mono text-xs">
            {logs.length === 0 ? (
              <div className="oled-screen flex flex-col items-start gap-2 p-4 text-slate-300">
                <p>
                  <span className="text-emerald-400">$</span> Ready — click{' '}
                  <strong className="text-[#22d3ee]">Run Live Full-Stack Check</strong> to execute
                  real HTTP probes across Vision AI, DBSCAN GIS, WhatsApp Webhook, and Security
                  endpoints.
                </p>
                <p className="text-[11px] text-slate-400">
                  Server time: {status?.server_time || 'syncing…'} · Compute:{' '}
                  {status?.compute_ms ?? '—'}ms
                </p>
              </div>
            ) : (
              logs.map((item) => (
                <div
                  key={item.id}
                  className="oled-screen px-3.5 py-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                      <CheckCircle2
                        className={`h-3.5 w-3.5 ${
                          item.status === 'ok' ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      />
                      {item.endpoint}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      <span
                        className={
                          item.status === 'ok' ? 'text-emerald-400' : 'text-rose-400'
                        }
                      >
                        HTTP {item.httpCode}
                      </span>{' '}
                      · {item.latencyMs}ms · {item.timestamp}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-[#22d3ee]">{item.summary}</p>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Right: Real Backend Audit Trail */}
        <div className="spruce-deck flex flex-col overflow-hidden lg:col-span-6">
          <div className="flex items-center justify-between border-b border-white/12 px-5 py-3.5">
            <span className="inline-flex items-center gap-2 font-mono text-xs font-semibold text-white">
              <Activity className="h-4 w-4 text-emerald-400" />
              Live Backend Audit Ledger
            </span>
            <span className="font-mono text-[10px] text-emerald-100/60">
              Latest persisted mutations
            </span>
          </div>
          <div className="vg-scroll max-h-72 flex-1 divide-y divide-white/10 overflow-y-auto">
            {(status?.recent_events || []).map((evt) => (
              <Link
                key={evt.id}
                href={`/reports/${evt.report_id}`}
                className="flex items-start justify-between gap-3 px-5 py-3 transition hover:bg-white/[0.06]"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                    <span className="text-[#22d3ee]">{evt.ticket_code}</span>
                    <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] uppercase text-emerald-100">
                      {evt.event_type.replace(/_/g, ' ')}
                    </span>
                    <span className="text-emerald-100/55">
                      {evt.ward_name}, {evt.city}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-1 text-xs text-slate-100">{evt.message}</p>
                  <p className="mt-0.5 text-[11px] text-emerald-100/55">Actor: {evt.actor_name}</p>
                </div>
                <span className="shrink-0 font-mono text-[10px] text-emerald-100/60">
                  {formatRelativeTime(evt.created_at)}
                </span>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
