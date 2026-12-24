'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { FileWarning, ShieldCheck } from 'lucide-react';
import { AnimatedCounter } from '@/components/AnimatedCounter';
import { CommandIntelligenceHub } from '@/components/CommandIntelligenceHub';
import { EscrowNoticeModal } from '@/components/EscrowNoticeModal';
import { SeverityBadge, StatusBadge } from '@/components/StatusBadge';
import {
  apiFetch,
  CATEGORY_LABELS,
  formatRelativeTime,
  type AnalyticsPayload,
  type CivicReport,
  type ContractorMetric,
  type WardMetrics,
  type WorkerSummary,
} from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { CITIES, type CityId } from '@/lib/cities';

function sanitizeCsvCell(val: string | number | boolean | null | undefined): string {
  const s = val == null ? '' : String(val);
  const formulaSafe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${formulaSafe.replace(/"/g, '""')}"`;
}

export default function AuthorityDashboardPage() {
  const { user } = useAuth();
  const [reports, setReports] = useState<CivicReport[]>([]);
  const [workers, setWorkers] = useState<WorkerSummary[]>([]);
  const [wards, setWards] = useState<WardMetrics[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsPayload | null>(null);
  const [selectedCity, setSelectedCity] = useState<CityId | 'all'>('bengaluru');
  const [filterTab, setFilterTab] = useState<'queue' | 'active' | 'verify' | 'resolved'>('queue');
  const [selectedWorker, setSelectedWorker] = useState<Record<string, string>>({});
  const [assigningId, setAssigningId] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [noticeContractor, setNoticeContractor] = useState<ContractorMetric | null>(null);
  const [escalating, setEscalating] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const handleRunEscalation = async () => {
    if (user?.role !== 'authority') {
      setBanner('Authority credentials required. Sign in via /login as a Municipal Commissioner.');
      return;
    }
    setEscalating(true);
    setBanner(null);
    try {
      const res = await apiFetch<{ warnings_75_pct: number; breached_100_pct: number }>(
        '/api/cron/escalate',
        { method: 'POST' }
      );
      setBanner(
        `SLA Sweep Complete: ${res.breached_100_pct} breached (escalated to Ward Heads) · ${res.warnings_75_pct} at 75% warning.`
      );
    } catch (err) {
      setBanner(err instanceof Error ? err.message : 'SLA sweep failed');
    } finally {
      setEscalating(false);
    }
  };

  const loadAll = useCallback(async () => {
    const [repRes, workRes, wardRes, anaRes] = await Promise.all([
      apiFetch<{ reports: CivicReport[] }>(`/api/reports?city=${selectedCity}`),
      apiFetch<{ workers: WorkerSummary[] }>('/api/auth/workers'),
      apiFetch<{ wards: WardMetrics[] }>(`/api/gis/wards?city=${selectedCity}`),
      apiFetch<AnalyticsPayload>(`/api/gis/analytics?city=${selectedCity}`),
    ]);
    setReports(repRes.reports);
    setWorkers(workRes.workers);
    setWards(wardRes.wards);
    setAnalytics(anaRes);
    setLoaded(true);
  }, [selectedCity]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleAssign = async (reportId: string) => {
    if (user?.role !== 'authority') {
      setBanner('Authority sign-in required to dispatch field engineers. Open /login to authenticate.');
      return;
    }
    const workerId = selectedWorker[reportId] || workers[0]?.id;
    if (!workerId) return;
    setAssigningId(reportId);
    setBanner(null);
    try {
      const res = await apiFetch<{ report: CivicReport }>(`/api/reports/${reportId}/assign`, {
        method: 'PATCH',
        body: JSON.stringify({
          worker_id: workerId,
          note: 'Dispatched from Municipal Command Hub',
        }),
      });
      setReports((prev) => prev.map((r) => (r.id === reportId ? res.report : r)));
      setBanner(`Assigned ${res.report.ticket_code} to ${res.report.assigned_worker_name}.`);
      loadAll();
    } catch (err) {
      setBanner(err instanceof Error ? err.message : 'Assignment failed');
    } finally {
      setAssigningId(null);
    }
  };

  const filteredReports = reports.filter((r) => {
    if (filterTab === 'queue') return ['reported', 'triaged', 'reopened'].includes(r.status);
    if (filterTab === 'active') return ['assigned', 'in_progress'].includes(r.status);
    if (filterTab === 'verify') return r.status === 'resolved_pending_verification';
    return r.status === 'verified_resolved';
  });

  const maxCatTotal = Math.max(1, ...(analytics?.by_category.map((c) => c.total) || [1]));

  const handleExportCsv = () => {
    const headers = [
      'Ticket Code',
      'City',
      'Ward',
      'Category',
      'Severity',
      'Urgency Score',
      'Status',
      'Contractor',
      'Repair Budget INR',
      'Warranty Days',
      'Warranty Breach',
      'Warranty Parent',
      'Created At',
    ];
    const rows = reports.map((r) => [
      r.ticket_code,
      r.city || 'Bengaluru',
      r.ward_name,
      CATEGORY_LABELS[r.category] || r.category,
      r.severity,
      r.urgency_score,
      r.status,
      r.contractor_name || 'Municipal Crew',
      r.repair_cost_inr ?? 0,
      r.warranty_days ?? '',
      r.warranty_breach ? 'YES_HOLD' : 'NO',
      r.warranty_parent_code || '',
      r.created_at,
    ]);
    const csv = [headers, ...rows]
      .map((row) => row.map((cell) => sanitizeCsvCell(cell)).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `civicpulse-${selectedCity}-audit-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-6 px-4 pt-24 pb-28 sm:px-6 md:pb-12">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-900/10 pb-5 lg:flex-row lg:items-end">
        <div>
          <div className="mb-2.5 flex flex-wrap items-center gap-1.5 print:hidden">
            <div className="ios-seg-track flex flex-wrap items-center gap-0.5">
              {CITIES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedCity(c.id)}
                  className={`cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition ${
                    selectedCity === c.id ? 'ios-seg-active' : 'text-slate-600 hover:text-slate-950'
                  }`}
                >
                  {c.name} · {c.authority}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setSelectedCity('all')}
                className={`cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition ${
                  selectedCity === 'all' ? 'ios-seg-active' : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                All 3 Cities
              </button>
            </div>
          </div>
          <h1 className="font-display text-3xl font-bold text-slate-950 sm:text-4xl">
            Authority <span className="text-[#ff4f00]">dispatch</span>
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Assign field engineers, enforce contractor defect warranties, and export audit briefs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <button
            type="button"
            disabled={escalating}
            onClick={handleRunEscalation}
            className="vg-btn-glass min-h-9 px-3.5 text-xs text-amber-800 hover:border-amber-500/45"
          >
            {escalating ? 'Escalating…' : 'Run SLA Escalation'}
          </button>
          <button type="button" onClick={handleExportCsv} className="vg-btn-glass min-h-9 px-3.5 text-xs">
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-none stroke-current" strokeWidth={2}>
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
            Export Audit CSV
          </button>
          <button type="button" onClick={() => window.print()} className="vg-btn-glass min-h-9 px-3.5 text-xs">
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-none stroke-current" strokeWidth={2}>
              <polyline points="6 9 6 2 18 2 18 9" />
              <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
              <rect x="6" y="14" width="12" height="8" />
            </svg>
            Print Brief
          </button>
          {user?.role !== 'authority' ? (
            <Link href="/login?next=/dashboard" className="vg-btn-primary min-h-9 text-xs">
              <ShieldCheck className="h-4 w-4" />
              Authority Sign-In
            </Link>
          ) : (
            <div className="vg-pill inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-800">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
              {user.name}
            </div>
          )}
        </div>
      </div>

      {banner && (
        <div role="status" className="spruce-deck border-emerald-400/35 px-5 py-3.5 text-sm text-white">
          {banner}
        </div>
      )}

      {/* 4-Column Botanical Spruce & OLED Hardware Metric Strip */}
      <section className="spruce-deck grid grid-cols-2 gap-3 p-3.5 sm:p-4 lg:grid-cols-4">
        <div className="oled-screen min-w-0 p-3.5 sm:p-4">
          <p className="text-[11px] text-slate-400 sm:text-xs">Needs dispatch</p>
          <p className="mt-2 font-mono text-xl font-bold leading-tight tracking-tight text-white sm:text-2xl lg:text-3xl">
            {loaded ? <AnimatedCounter value={analytics?.summary.unassigned_queue ?? 0} /> : '—'}
          </p>
        </div>
        <div className="oled-screen min-w-0 p-3.5 sm:p-4">
          <p className="text-[11px] text-slate-400 sm:text-xs">Urgent hazards</p>
          <p className="mt-2 font-mono text-xl font-bold leading-tight tracking-tight text-[#ff6b2b] sm:text-2xl lg:text-3xl">
            {loaded ? <AnimatedCounter value={analytics?.summary.urgent_open ?? 0} /> : '—'}
          </p>
        </div>
        <div className="oled-screen min-w-0 p-3.5 sm:p-4">
          <p className="text-[11px] text-slate-400 sm:text-xs">Awaiting citizen sign-off</p>
          <p className="mt-2 font-mono text-xl font-bold leading-tight tracking-tight text-amber-300 sm:text-2xl lg:text-3xl">
            {loaded ? <AnimatedCounter value={analytics?.summary.pending_verification ?? 0} /> : '—'}
          </p>
        </div>
        <div className="oled-screen min-w-0 p-3.5 sm:p-4">
          <p className="text-[11px] text-slate-400 sm:text-xs">Verified resolution rate</p>
          <p className="mt-2 font-mono text-xl font-bold leading-tight tracking-tight text-emerald-400 sm:text-2xl lg:text-3xl">
            {loaded ? <AnimatedCounter value={analytics?.summary.resolution_rate_pct ?? 0} suffix="%" /> : '—'}
          </p>
        </div>
      </section>

      {/* ROI & Warranty Impact Strip */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="vg-panel min-w-0 p-3.5 sm:p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Duplicate truck rolls saved</p>
          <p className="mt-1.5 font-mono text-[18px] font-bold leading-tight tracking-tight text-sky-700 sm:text-2xl">
            {loaded ? `₹${(analytics?.roi?.truck_rolls_saved_inr ?? 0).toLocaleString('en-IN')}` : '—'}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {loaded ? `${analytics?.roi?.duplicates_prevented ?? 0} clustered dispatches avoided` : 'Loading telemetry…'}
          </p>
        </div>
        <div className="vg-panel min-w-0 p-3.5 sm:p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Warranty payouts frozen</p>
          <p className="mt-1.5 font-mono text-[18px] font-bold leading-tight tracking-tight text-rose-600 sm:text-2xl">
            {loaded ? `₹${(analytics?.roi?.frozen_payouts_inr ?? 0).toLocaleString('en-IN')}` : '—'}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {loaded ? `${analytics?.roi?.warranty_breaches ?? 0} repeat-failure breach hold(s)` : 'Scanning escrow…'}
          </p>
        </div>
        <div className="vg-panel min-w-0 p-3.5 sm:p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">SLA compliance</p>
          <p className="mt-1.5 font-mono text-[18px] font-bold leading-tight tracking-tight text-emerald-700 sm:text-2xl">
            {loaded ? `${analytics?.roi?.sla_compliance_pct ?? 100}%` : '—'}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">Within target response window</p>
        </div>
        <div className="vg-panel min-w-0 p-3.5 sm:p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Audited contract book</p>
          <p className="mt-1.5 font-mono text-[18px] font-bold leading-tight tracking-tight text-slate-900 sm:text-2xl">
            {loaded ? `₹${(analytics?.roi?.audited_contract_value_inr ?? 0).toLocaleString('en-IN')}` : '—'}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">Tracked across active civic work orders</p>
        </div>
      </section>

      {/* AI Copilot, Proactive Sensing, SHA-256 RTI & CPGRAMS Hub */}
      <CommandIntelligenceHub
        selectedCity={selectedCity}
        ensureAuthority={async () => {
          if (user?.role !== 'authority') {
            throw new Error('Authority sign-in required at /login before committing municipal actions.');
          }
        }}
        onTicketCreated={(msg) => {
          setBanner(msg);
          void loadAll();
        }}
      />

      {/* Dispatch Table */}
      <section className="vg-panel overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-900/10 px-5 py-4">
          <h2 className="text-base font-bold text-slate-900">Complaint queue</h2>
          <div className="ios-seg-track flex flex-wrap gap-1">
            {(
              [
                { id: 'queue', label: 'Needs dispatch' },
                { id: 'active', label: 'Assigned' },
                { id: 'verify', label: 'Pending review' },
                { id: 'resolved', label: 'Resolved' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilterTab(t.id)}
                className={`cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                  filterTab === t.id ? 'ios-seg-active' : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Mobile Card Queue (Zero horizontal scroll on 390px) */}
        <div className="divide-y divide-slate-900/10 md:hidden">
          {filteredReports.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-slate-500">
              No complaints in this stage.
            </p>
          ) : (
            filteredReports.map((r) => (
              <div key={r.id} className="space-y-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link
                      href={`/reports/${r.id}`}
                      className="font-mono text-xs font-bold text-[#ff4f00] hover:underline"
                    >
                      {r.ticket_code}
                    </Link>
                    <p className="mt-0.5 text-sm font-semibold text-slate-900">{r.title}</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {r.ward_name} · {r.department} · {formatRelativeTime(r.created_at)}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <SeverityBadge severity={r.severity} />
                    <span className="font-mono text-[11px] font-medium text-slate-500">
                      {r.urgency_score}/100
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <StatusBadge status={r.status} />
                  {r.status === 'verified_resolved' && (
                    <span className="text-xs font-semibold text-emerald-700">
                      Closed by {r.assigned_worker_name || 'Crew'}
                    </span>
                  )}
                </div>

                {r.status !== 'verified_resolved' && (
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <select
                      aria-label={`Assign worker for ${r.ticket_code}`}
                      value={selectedWorker[r.id] || r.assigned_worker_id || workers[0]?.id || ''}
                      onChange={(e) =>
                        setSelectedWorker((prev) => ({ ...prev, [r.id]: e.target.value }))
                      }
                      className="vg-select min-h-9 flex-1 py-1.5 text-xs"
                    >
                      {workers.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.name} ({w.active_tasks} active)
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={assigningId === r.id}
                      onClick={() => handleAssign(r.id)}
                      className="vg-btn-primary min-h-9 w-full px-4 text-xs sm:w-auto"
                    >
                      {assigningId === r.id
                        ? '…'
                        : r.assigned_worker_id
                          ? 'Reassign'
                          : 'Assign'}
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        <div className="hidden overflow-x-auto md:block">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-900/10 bg-slate-50/70 text-xs font-semibold text-slate-500">
              <tr>
                <th className="px-3 py-3.5 lg:px-5">Ticket</th>
                <th className="px-3 py-3.5 lg:px-5">Ward & department</th>
                <th className="px-3 py-3.5 lg:px-5">Severity</th>
                <th className="hidden px-3 py-3.5 xl:table-cell lg:px-5">Status</th>
                <th className="px-3 py-3.5 lg:px-5">Assignment</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-900/8">
              {filteredReports.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-sm text-slate-500">
                    No complaints in this stage.
                  </td>
                </tr>
              ) : (
                filteredReports.map((r) => (
                  <tr key={r.id} className="transition hover:bg-slate-50/80">
                    <td className="max-w-[200px] px-3 py-4 lg:max-w-xs lg:px-5">
                      <Link
                        href={`/reports/${r.id}`}
                        className="font-mono text-xs font-bold text-[#ff4f00] hover:underline"
                      >
                        {r.ticket_code}
                      </Link>
                      <p className="mt-0.5 font-semibold text-slate-900 line-clamp-1">{r.title}</p>
                      <p className="text-xs text-slate-500">
                        {CATEGORY_LABELS[r.category] || r.category} ·{' '}
                        {formatRelativeTime(r.created_at)}
                      </p>
                    </td>
                    <td className="px-3 py-4 text-xs lg:px-5">
                      <p className="font-semibold text-slate-900">{r.ward_name}</p>
                      <p className="text-slate-500">{r.department}</p>
                    </td>
                    <td className="px-3 py-4 lg:px-5">
                      <div className="flex flex-col items-start gap-1">
                        <SeverityBadge severity={r.severity} />
                        <span className="font-mono text-[11px] font-medium text-slate-500">
                          {r.urgency_score}/100
                        </span>
                      </div>
                    </td>
                    <td className="hidden px-3 py-4 xl:table-cell lg:px-5">
                      <StatusBadge status={r.status} />
                    </td>
                    <td className="px-3 py-4 lg:px-5">
                      {r.status === 'verified_resolved' ? (
                        <span className="text-xs font-semibold text-emerald-700">
                          Closed by {r.assigned_worker_name || 'Crew'}
                        </span>
                      ) : (
                        <div className="flex items-center gap-2">
                          <select
                            aria-label={`Assign worker for ${r.ticket_code}`}
                            value={
                              selectedWorker[r.id] || r.assigned_worker_id || workers[0]?.id || ''
                            }
                            onChange={(e) =>
                              setSelectedWorker((prev) => ({ ...prev, [r.id]: e.target.value }))
                            }
                            className="vg-select min-h-9 min-w-36 py-1.5 text-xs lg:min-w-44"
                          >
                            {workers.map((w) => (
                              <option key={w.id} value={w.id}>
                                {w.name} ({w.active_tasks} active)
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            disabled={assigningId === r.id}
                            onClick={() => handleAssign(r.id)}
                            className="vg-btn-primary min-h-9 px-3 text-xs lg:px-4"
                          >
                            {assigningId === r.id
                              ? '…'
                              : r.assigned_worker_id
                                ? 'Reassign'
                                : 'Assign'}
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Analytics Row */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="vg-panel p-6 lg:col-span-5">
          <h2 className="border-b border-slate-900/10 pb-3 text-base font-bold text-slate-900">
            Incidents by category
          </h2>
          <div className="mt-4 space-y-3.5">
            {analytics?.by_category.map((c) => (
              <div key={c.category}>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700">
                    {CATEGORY_LABELS[c.category] || c.category}
                  </span>
                  <span className="font-mono font-medium text-slate-500">
                    {c.open} open / {c.total}
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full rounded-full bg-[#0b2b26]"
                    style={{ width: `${Math.round((c.total / maxCatTotal) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="vg-panel p-6 lg:col-span-7">
          <h2 className="border-b border-slate-900/10 pb-3 text-base font-bold text-slate-900">
            Ward breakdown
          </h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-900/10 text-slate-500">
                <tr>
                  <th className="pb-2.5 font-semibold">Ward</th>
                  <th className="hidden pb-2.5 font-semibold sm:table-cell">Zone</th>
                  <th className="pb-2.5 text-right font-semibold">Open</th>
                  <th className="pb-2.5 text-right font-semibold">Urgent</th>
                  <th className="pb-2.5 text-right font-semibold">Resolved</th>
                  <th className="pb-2.5 text-right font-semibold">Urgency</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-900/8">
                {wards.map((w) => (
                  <tr key={w.id} className="hover:bg-slate-50">
                    <td className="py-3 pr-2 font-semibold text-slate-900">
                      {w.name} <span className="font-mono text-[10px] text-slate-500">{w.code}</span>
                    </td>
                    <td className="hidden py-3 text-slate-600 sm:table-cell">{w.zone}</td>
                    <td className="py-3 text-right font-mono font-semibold text-slate-900">{w.open_reports}</td>
                    <td className="py-3 text-right font-mono font-semibold text-rose-600">{w.urgent_reports}</td>
                    <td className="py-3 text-right font-mono font-semibold text-emerald-700">
                      {w.resolved_reports}
                    </td>
                    <td className="py-3 text-right font-mono font-medium text-slate-600">
                      {w.avg_open_urgency ?? '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Focused Warranty Breach Summary Linking to Centralized Contractor Portal */}
      <section className="vg-panel flex flex-wrap items-center justify-between gap-4 p-5">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-bold text-slate-900">
              Contractor Warranty &amp; Escrow Enforcement
            </h2>
            <span className="rounded-full border border-slate-900/12 bg-slate-100 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
              {analytics?.contractors?.length ?? 0} empaneled vendors
            </span>
          </div>
          <p className="text-xs text-slate-600">
            Repeat failures within 45 m inside 180-day SLA freeze contractor escrow automatically. Manage work orders, BOQ sign-offs, and warranty holds in the Contractor Portal.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(analytics?.contractors || [])
            .filter((c) => c.warranty_breaches > 0)
            .slice(0, 2)
            .map((c) => (
              <button
                key={c.contractor_name}
                type="button"
                onClick={() => setNoticeContractor(c)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-rose-500/35 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
              >
                <FileWarning className="h-3.5 w-3.5" />
                Escrow Notice: {c.contractor_name.split(' ')[0]} ({c.warranty_breaches})
              </button>
            ))}
          <Link href="/contractors" className="vg-btn-primary text-xs">
            Open Contractor Portal →
          </Link>
        </div>
      </section>

      {noticeContractor && (
        <EscrowNoticeModal
          contractor={noticeContractor}
          breachReports={reports.filter(
            (r) => r.contractor_name === noticeContractor.contractor_name && r.warranty_breach
          )}
          cityScope={selectedCity}
          onClose={() => setNoticeContractor(null)}
        />
      )}
    </div>
  );
}
