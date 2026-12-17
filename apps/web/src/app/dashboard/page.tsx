'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ShieldCheck } from 'lucide-react';
import { AnimatedCounter } from '@/components/AnimatedCounter';
import { SeverityBadge, StatusBadge } from '@/components/StatusBadge';
import {
  apiFetch,
  CATEGORY_LABELS,
  formatRelativeTime,
  type AnalyticsPayload,
  type CivicReport,
  type WardMetrics,
  type WorkerSummary,
} from '@/lib/api';
import { useAuth } from '@/lib/auth';

export default function AuthorityDashboardPage() {
  const { user, loginDemo } = useAuth();
  const [reports, setReports] = useState<CivicReport[]>([]);
  const [workers, setWorkers] = useState<WorkerSummary[]>([]);
  const [wards, setWards] = useState<WardMetrics[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsPayload | null>(null);
  const [filterTab, setFilterTab] = useState<'queue' | 'active' | 'verify' | 'resolved'>('queue');
  const [selectedWorker, setSelectedWorker] = useState<Record<string, string>>({});
  const [assigningId, setAssigningId] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    const [repRes, workRes, wardRes, anaRes] = await Promise.all([
      apiFetch<{ reports: CivicReport[] }>('/api/reports'),
      apiFetch<{ workers: WorkerSummary[] }>('/api/auth/workers'),
      apiFetch<{ wards: WardMetrics[] }>('/api/gis/wards'),
      apiFetch<AnalyticsPayload>('/api/gis/analytics'),
    ]);
    setReports(repRes.reports);
    setWorkers(workRes.workers);
    setWards(wardRes.wards);
    setAnalytics(anaRes);
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleAssign = async (reportId: string) => {
    const workerId = selectedWorker[reportId] || workers[0]?.id;
    if (!workerId) return;
    setAssigningId(reportId);
    setBanner(null);
    try {
      if (user?.role !== 'authority') {
        await loginDemo('authority');
      }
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

  return (
    <div className="mx-auto max-w-[1440px] space-y-6 px-4 pt-24 pb-24 sm:px-6 md:pb-12">
      <div className="flex flex-col justify-between gap-4 border-b border-white/10 pb-5 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">
            Authority dispatch
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Assign field engineers, inspect ward health, and track resolution throughput.
          </p>
        </div>

        {user?.role !== 'authority' ? (
          <button
            type="button"
            onClick={() => loginDemo('authority')}
            className="vg-btn-primary"
          >
            <ShieldCheck className="h-4 w-4" />
            Switch to authority
          </button>
        ) : (
          <div className="vg-pill inline-flex items-center gap-2 px-4 py-2 text-xs text-slate-200">
            <ShieldCheck className="h-3.5 w-3.5 text-sky-400" />
            {user.name}
          </div>
        )}
      </div>

      {banner && (
        <div role="status" className="vg-panel-strong border-sky-400/35 px-5 py-3.5 text-sm text-sky-100">
          {banner}
        </div>
      )}

      {/* 4-Column Smoked Glass Metric Strip */}
      <section className="vg-panel grid grid-cols-2 divide-y divide-white/10 lg:grid-cols-4 lg:divide-x lg:divide-y-0">
        <div className="p-5">
          <p className="text-xs text-slate-400">Needs dispatch</p>
          <p className="mt-2 font-mono text-3xl font-semibold text-white">
            <AnimatedCounter value={analytics?.summary.unassigned_queue ?? 0} />
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-400">Urgent hazards</p>
          <p className="mt-2 font-mono text-3xl font-semibold text-rose-400">
            <AnimatedCounter value={analytics?.summary.urgent_open ?? 0} />
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-400">Awaiting citizen sign-off</p>
          <p className="mt-2 font-mono text-3xl font-semibold text-amber-300">
            <AnimatedCounter value={analytics?.summary.pending_verification ?? 0} />
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-400">Verified resolution rate</p>
          <p className="mt-2 font-mono text-3xl font-semibold text-emerald-400">
            <AnimatedCounter value={analytics?.summary.resolution_rate_pct ?? 0} suffix="%" />
          </p>
        </div>
      </section>

      {/* Dispatch Table */}
      <section className="vg-panel overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-4">
          <h2 className="text-base font-semibold text-white">Complaint queue</h2>
          <div className="flex flex-wrap gap-1 rounded-full border border-white/10 bg-white/4 p-1">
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
                className={`cursor-pointer rounded-full px-3 py-1.5 text-xs font-medium transition ${
                  filterTab === t.id
                    ? 'bg-white text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-white/10 text-xs font-medium text-slate-400">
              <tr>
                <th className="px-5 py-3.5">Ticket</th>
                <th className="px-5 py-3.5">Ward & department</th>
                <th className="px-5 py-3.5">Severity</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5">Assignment</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/8">
              {filteredReports.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-sm text-slate-400">
                    No complaints in this stage.
                  </td>
                </tr>
              ) : (
                filteredReports.map((r) => (
                  <tr key={r.id} className="transition hover:bg-white/[0.03]">
                    <td className="px-5 py-4 max-w-xs">
                      <Link
                        href={`/reports/${r.id}`}
                        className="font-mono text-xs text-sky-400 hover:underline"
                      >
                        {r.ticket_code}
                      </Link>
                      <p className="mt-0.5 font-medium text-white line-clamp-1">{r.title}</p>
                      <p className="text-xs text-slate-400">
                        {CATEGORY_LABELS[r.category] || r.category} ·{' '}
                        {formatRelativeTime(r.created_at)}
                      </p>
                    </td>
                    <td className="px-5 py-4 text-xs">
                      <p className="font-medium text-slate-100">{r.ward_name}</p>
                      <p className="text-slate-400">{r.department}</p>
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex flex-col items-start gap-1">
                        <SeverityBadge severity={r.severity} />
                        <span className="font-mono text-[11px] text-slate-400">
                          {r.urgency_score}/100
                        </span>
                      </div>
                    </td>
                    <td className="px-5 py-4">
                      <StatusBadge status={r.status} />
                    </td>
                    <td className="px-5 py-4">
                      {r.status === 'verified_resolved' ? (
                        <span className="text-xs text-emerald-300">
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
                            className="vg-select min-h-9 min-w-44 py-1.5 text-xs"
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
                            className="vg-btn-primary min-h-9 px-4 text-xs"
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
          <h2 className="border-b border-white/10 pb-3 text-base font-semibold text-white">
            Incidents by category
          </h2>
          <div className="mt-4 space-y-3.5">
            {analytics?.by_category.map((c) => (
              <div key={c.category}>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-200">
                    {CATEGORY_LABELS[c.category] || c.category}
                  </span>
                  <span className="font-mono text-slate-400">
                    {c.open} open / {c.total}
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-sky-400"
                    style={{ width: `${Math.round((c.total / maxCatTotal) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="vg-panel p-6 lg:col-span-7">
          <h2 className="border-b border-white/10 pb-3 text-base font-semibold text-white">
            Ward breakdown
          </h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 text-slate-400">
                <tr>
                  <th className="pb-2.5 font-medium">Ward</th>
                  <th className="pb-2.5 font-medium">Zone</th>
                  <th className="pb-2.5 text-right font-medium">Open</th>
                  <th className="pb-2.5 text-right font-medium">Urgent</th>
                  <th className="pb-2.5 text-right font-medium">Resolved</th>
                  <th className="pb-2.5 text-right font-medium">Urgency</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8">
                {wards.map((w) => (
                  <tr key={w.id} className="hover:bg-white/[0.03]">
                    <td className="py-3 font-medium text-white">
                      {w.name} <span className="font-mono text-[10px] text-slate-500">{w.code}</span>
                    </td>
                    <td className="py-3 text-slate-400">{w.zone}</td>
                    <td className="py-3 text-right font-mono text-white">{w.open_reports}</td>
                    <td className="py-3 text-right font-mono text-rose-400">{w.urgent_reports}</td>
                    <td className="py-3 text-right font-mono text-emerald-400">
                      {w.resolved_reports}
                    </td>
                    <td className="py-3 text-right font-mono text-slate-300">
                      {w.avg_open_urgency ?? '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}
