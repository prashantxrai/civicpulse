'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Camera,
  CheckCircle2,
  ExternalLink,
  HardHat,
  MapPin,
  Play,
  Sparkles,
  Upload,
} from 'lucide-react';
import { SeverityBadge, StatusBadge } from '@/components/StatusBadge';
import {
  API_BASE,
  apiFetch,
  CATEGORY_LABELS,
  formatRelativeTime,
  mediaUrl,
  type CivicReport,
  type VerificationAnalysis,
} from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { CITIES, type CityId } from '@/lib/cities';
import { compressImageFile } from '@/lib/imageCompress';

const SAMPLE_AFTER_BY_CATEGORY: Record<string, string> = {
  pothole: '/uploads/seed/pothole_after.png',
  garbage_dump: '/uploads/seed/garbage_after.png',
  illegal_dumping: '/uploads/seed/garbage_after.png',
  water_leakage: '/uploads/seed/water_after.png',
  drainage_blockage: '/uploads/seed/water_after.png',
  broken_streetlight: '/uploads/seed/streetlight_after.png',
  open_manhole: '/uploads/seed/manhole_after.png',
  damaged_infrastructure: '/uploads/seed/pothole_after.png',
};

export default function FieldWorkerPage() {
  const { user, loginDemo } = useAuth();
  const [reports, setReports] = useState<CivicReport[]>([]);
  const [loadingTasks, setLoadingTasks] = useState(true);
  const [cityFilter, setCityFilter] = useState<CityId | 'all'>('all');
  const [scope, setScope] = useState<'mine' | 'all'>('all');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [files, setFiles] = useState<Record<string, File | null>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastSubmitted, setLastSubmitted] = useState<{
    id: string;
    ticket_code: string;
    verdict: string;
    score: number;
    delta: number;
  } | null>(null);

  const loadTasks = useCallback(async () => {
    setLoadingTasks(true);
    try {
      const res = await apiFetch<{ reports: CivicReport[] }>(`/api/reports?city=${cityFilter}`);
      setReports(res.reports);
    } finally {
      setLoadingTasks(false);
    }
  }, [cityFilter]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  const ensureWorker = async () => {
    if (user?.role !== 'field_worker' && user?.role !== 'authority') {
      await loginDemo('field_worker');
    }
  };

  const handleStartWork = async (reportId: string) => {
    setBusyId(reportId);
    setError(null);
    try {
      await ensureWorker();
      const res = await apiFetch<{ report: CivicReport }>(`/api/reports/${reportId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: 'in_progress',
          note: 'Field crew arrived on-site and commenced repair.',
        }),
      });
      setReports((prev) => prev.map((r) => (r.id === reportId ? res.report : r)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start repair');
    } finally {
      setBusyId(null);
    }
  };

  const attachSampleAfterPhoto = async (report: CivicReport) => {
    const seedPath = SAMPLE_AFTER_BY_CATEGORY[report.category] || '/uploads/seed/pothole_after.png';
    const resp = await fetch(`${API_BASE}${seedPath}`);
    const blob = await resp.blob();
    const file = new File([blob], `after_${report.ticket_code}.png`, { type: 'image/png' });
    setFiles((prev) => ({ ...prev, [report.id]: file }));
    setNotes((prev) => ({
      ...prev,
      [report.id]:
        prev[report.id] ||
        'Site repaired, surface cleared and inspected as per municipal standards.',
    }));
  };

  const handleUploadResolution = async (report: CivicReport) => {
    const file = files[report.id];
    if (!file) return;
    setBusyId(report.id);
    setError(null);
    try {
      await ensureWorker();
      const form = new FormData();
      form.append('after_image', file);
      form.append('note', notes[report.id] || 'Repair completed on site.');
      const res = await apiFetch<{
        report: CivicReport;
        verification: VerificationAnalysis | null;
      }>(`/api/reports/${report.id}/resolve`, {
        method: 'POST',
        body: form,
      });
      setReports((prev) => prev.map((r) => (r.id === report.id ? res.report : r)));
      if (res.verification) {
        setLastSubmitted({
          id: report.id,
          ticket_code: report.ticket_code,
          verdict: res.verification.verdict,
          score: res.verification.verification_score,
          delta: res.verification.visual_change_pct,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to upload resolution proof');
    } finally {
      setBusyId(null);
    }
  };

  const actionable = reports.filter((r) => {
    const isTask = ['assigned', 'in_progress', 'reopened'].includes(r.status);
    if (!isTask) return false;
    if (scope === 'mine' && user?.role === 'field_worker') {
      return r.assigned_worker_id === user.id;
    }
    return true;
  });

  const recentlySubmitted = reports.filter((r) =>
    ['resolved_pending_verification', 'verified_resolved'].includes(r.status)
  );

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 pt-24 pb-24 sm:px-6 md:pb-12">
      <div className="flex flex-col justify-between gap-4 border-b border-white/10 pb-5 sm:flex-row sm:items-end">
        <div>
          <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#ff9f0a]">
            [ Field Execution ] Multi-City Crew Console
          </span>
          <h1 className="mt-1.5 font-display text-3xl font-semibold text-white sm:text-4xl">
            Field <em className="font-serif-accent">ops</em>
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Live work orders across Bengaluru, Pune &amp; Indore with post-repair AI photo verification.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCityFilter('all')}
              className={`cursor-pointer rounded-full px-3 py-1 text-xs font-medium transition ${
                cityFilter === 'all'
                  ? 'bg-[#e8b48a] font-semibold text-[#2a1406]'
                  : 'border border-white/12 bg-white/[0.04] text-slate-300 hover:bg-white/10 hover:text-white'
              }`}
            >
              All 3 Cities
            </button>
            {CITIES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setCityFilter(c.id)}
                className={`cursor-pointer rounded-full px-3 py-1 text-xs font-medium transition ${
                  cityFilter === c.id
                    ? 'bg-[#e8b48a] font-semibold text-[#2a1406]'
                    : 'border border-white/12 bg-white/[0.04] text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                {c.name}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {user?.role !== 'field_worker' && (
            <button
              type="button"
              onClick={() => loginDemo('field_worker')}
              className="vg-btn-glass text-xs"
            >
              <HardHat className="h-3.5 w-3.5 text-amber-400" />
              Switch to field worker
            </button>
          )}
          <div className="flex rounded-full border border-white/10 bg-white/4 p-1">
            <button
              type="button"
              onClick={() => setScope('mine')}
              className={`cursor-pointer rounded-full px-3 py-1.5 text-xs font-medium transition ${
                scope === 'mine' ? 'bg-white text-slate-950' : 'text-slate-400 hover:text-white'
              }`}
            >
              My queue
            </button>
            <button
              type="button"
              onClick={() => setScope('all')}
              className={`cursor-pointer rounded-full px-3 py-1.5 text-xs font-medium transition ${
                scope === 'all' ? 'bg-white text-slate-950' : 'text-slate-400 hover:text-white'
              }`}
            >
              All dispatched
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="vg-panel-strong border-rose-400/35 px-5 py-3.5 text-sm text-rose-200"
        >
          {error}
        </div>
      )}

      {lastSubmitted && (
        <div
          role="status"
          className="vg-panel-strong flex flex-wrap items-center justify-between gap-4 border-emerald-400/35 p-5"
        >
          <div className="space-y-1">
            <p className="text-sm font-semibold text-white">
              Verified {lastSubmitted.ticket_code} ·{' '}
              <span className="font-mono text-emerald-300">Score {lastSubmitted.score}/100</span>{' '}
              <span className="font-mono text-xs text-slate-400">
                (Delta {lastSubmitted.delta}%)
              </span>
            </p>
            <p className="text-xs text-slate-300">{lastSubmitted.verdict}</p>
          </div>
          <Link href={`/reports/${lastSubmitted.id}`} className="vg-btn-primary min-h-9 px-4 text-xs">
            Inspect slider
          </Link>
        </div>
      )}

      <div className="space-y-5">
        {loadingTasks ? (
          <div className="vg-panel p-10 text-center text-sm text-slate-400">
            Syncing multi-city field work orders…
          </div>
        ) : actionable.length === 0 ? (
          <div className="vg-panel p-10 text-center">
            <CheckCircle2 className="mx-auto h-7 w-7 text-emerald-400" />
            <p className="mt-3 text-sm font-medium text-white">No pending tasks in this queue.</p>
            <p className="mt-1 text-xs text-slate-400">
              Switch to All dispatched or assign tickets from the Authority view.
            </p>
          </div>
        ) : (
          actionable.map((r) => {
            const beforeSrc = mediaUrl(r.image_url);
            const selectedFile = files[r.id];

            return (
              <article key={r.id} className="vg-panel p-5 sm:p-6">
                <div className="grid grid-cols-1 gap-5 md:grid-cols-12">
                  <div className="space-y-3 md:col-span-5">
                    {beforeSrc && (
                      <div className="relative h-52 overflow-hidden rounded-2xl border border-white/14">
                        <span className="vg-pill absolute top-3 left-3 px-2.5 py-0.5 text-[11px] font-medium text-white">
                          Before
                        </span>
                        <img src={beforeSrc} alt={r.title} className="compare-img" />
                      </div>
                    )}
                    <div className="vg-cell flex items-center justify-between px-3.5 py-2.5 text-xs">
                      <span className="flex items-center gap-1.5 font-mono text-sky-300">
                        <MapPin className="h-3.5 w-3.5" />
                        {r.lat.toFixed(4)}, {r.lng.toFixed(4)}
                      </span>
                      <a
                        href={`https://www.openstreetmap.org/?mlat=${r.lat}&mlon=${r.lng}#map=16/${r.lat}/${r.lng}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-slate-200 hover:text-white"
                      >
                        Directions
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  </div>

                  <div className="flex flex-col justify-between gap-4 md:col-span-7">
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Link
                          href={`/reports/${r.id}`}
                          className="font-mono text-xs text-sky-400 hover:underline"
                        >
                          {r.ticket_code} · {r.ward_name}
                        </Link>
                        <div className="flex items-center gap-2">
                          <SeverityBadge severity={r.severity} />
                          <StatusBadge status={r.status} />
                        </div>
                      </div>
                      <h2 className="mt-2 text-lg font-semibold text-white">{r.title}</h2>
                      <p className="mt-1 text-xs leading-relaxed text-slate-300">{r.description}</p>
                      <p className="mt-2 text-xs text-slate-400">
                        {r.address} · Assigned to {r.assigned_worker_name || 'Unassigned'} ·{' '}
                        {formatRelativeTime(r.created_at)}
                      </p>
                    </div>

                    <div className="vg-cell space-y-3 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-medium text-white">Resolution upload</span>
                        {r.status !== 'in_progress' && (
                          <button
                            type="button"
                            disabled={busyId === r.id}
                            onClick={() => handleStartWork(r.id)}
                            className="vg-btn-glass min-h-8 px-3 text-xs"
                          >
                            <Play className="h-3 w-3 text-amber-400" />
                            Start repair
                          </button>
                        )}
                      </div>

                      <input
                        type="text"
                        value={notes[r.id] || ''}
                        onChange={(e) => setNotes((prev) => ({ ...prev, [r.id]: e.target.value }))}
                        placeholder="Repair notes (hot-mix bitumen filled and compacted)…"
                        className="vg-input min-h-9 py-1.5 text-xs"
                      />

                      <div className="flex flex-wrap items-center gap-2">
                        <label className="vg-btn-glass min-h-9 cursor-pointer px-3 text-xs">
                          <Camera className="h-3.5 w-3.5 text-sky-400" />
                          <span className="max-w-40 truncate">
                            {selectedFile ? selectedFile.name : 'After-photo'}
                          </span>
                          <input
                            type="file"
                            accept="image/*"
                            capture="environment"
                            onChange={async (e) => {
                              const rawFile = e.target.files?.[0];
                              if (!rawFile) return;
                              const compressed = await compressImageFile(rawFile);
                              setFiles((prev) => ({
                                ...prev,
                                [r.id]: compressed,
                              }));
                            }}
                            className="hidden"
                          />
                        </label>

                        <button
                          type="button"
                          onClick={() => attachSampleAfterPhoto(r)}
                          className="vg-btn-glass min-h-9 px-3 text-xs"
                        >
                          <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                          Sample photo
                        </button>

                        <button
                          type="button"
                          disabled={!selectedFile || busyId === r.id}
                          onClick={() => handleUploadResolution(r)}
                          className="vg-btn-primary ml-auto min-h-9 px-4 text-xs"
                        >
                          <Upload className="h-3.5 w-3.5" />
                          {busyId === r.id ? 'Verifying…' : 'Submit'}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </article>
            );
          })
        )}
      </div>

      {recentlySubmitted.length > 0 && (
        <section className="space-y-3 border-t border-white/10 pt-6">
          <h2 className="text-base font-semibold text-white">
            Submitted resolutions ({recentlySubmitted.length})
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {recentlySubmitted.map((r) => (
              <Link
                key={r.id}
                href={`/reports/${r.id}`}
                className="vg-panel flex items-center justify-between gap-3 p-4 transition hover:border-white/24"
              >
                <div className="min-w-0">
                  <p className="font-mono text-xs text-sky-400">
                    {r.ticket_code} · {CATEGORY_LABELS[r.category]}
                  </p>
                  <p className="mt-0.5 truncate text-sm font-medium text-white">{r.title}</p>
                </div>
                <StatusBadge status={r.status} />
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
