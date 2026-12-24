'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Camera,
  CheckCircle2,
  ExternalLink,
  HardHat,
  MapPin,
  Navigation,
  Play,
  Radio,
  Route,
  Upload,
} from 'lucide-react';
import { CivicMap } from '@/components/CivicMap';
import { SeverityBadge, StatusBadge } from '@/components/StatusBadge';
import {
  apiFetch,
  CATEGORY_LABELS,
  formatRelativeTime,
  mediaUrl,
  type CivicReport,
  type CrewLocationPing,
  type PhotoForensics,
  type VerificationAnalysis,
} from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { CITIES, type CityId } from '@/lib/cities';
import { compressImageFile } from '@/lib/imageCompress';

interface RoutePlanData {
  stops: Array<{
    stop_number: number;
    report_id: string;
    ticket_code: string;
    title: string;
    ward_name: string;
    severity: string;
    leg_distance_km: number;
    leg_drive_minutes: number;
    estimated_repair_hours: number;
    equipment_needed: string;
  }>;
  total_distance_km: number;
  distance_saved_km: number;
  fuel_saved_pct: number;
  estimated_drive_minutes: number;
  estimated_repair_hours: number;
  waypoints: Array<[number, number]>;
  google_maps_url: string | null;
}

export default function FieldWorkerPage() {
  const { user } = useAuth();
  const [reports, setReports] = useState<CivicReport[]>([]);
  const [routePlan, setRoutePlan] = useState<RoutePlanData | null>(null);
  const [crews, setCrews] = useState<CrewLocationPing[]>([]);
  const [pingingGps, setPingingGps] = useState(false);
  const [captureModes, setCaptureModes] = useState<Record<string, 'camera' | 'upload'>>({});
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
    authenticity_score?: number;
  } | null>(null);

  const loadTasks = useCallback(async () => {
    setLoadingTasks(true);
    try {
      const workerParam =
        user?.role === 'field_worker' ? `&worker_id=${encodeURIComponent(user.id)}` : '';
      const [res, routeRes, gpsRes] = await Promise.all([
        apiFetch<{ reports: CivicReport[] }>(`/api/reports?city=${cityFilter}`),
        apiFetch<RoutePlanData>(`/api/field/route-plan?city=${cityFilter}${workerParam}`).catch(
          () => null
        ),
        apiFetch<{ crews: CrewLocationPing[] }>(`/api/field/gps?city=${cityFilter}`).catch(
          () => null
        ),
      ]);
      setReports(res.reports);
      if (routeRes) setRoutePlan(routeRes);
      if (gpsRes) setCrews(gpsRes.crews);
    } finally {
      setLoadingTasks(false);
    }
  }, [cityFilter, user?.id, user?.role]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  const ensureWorker = async () => {
    if (user?.role !== 'field_worker' && user?.role !== 'authority') {
      throw new Error('Field Engineer or Authority sign-in required. Please sign in at /login.');
    }
  };

  const handleBroadcastGps = async () => {
    setPingingGps(true);
    setError(null);
    try {
      await ensureWorker();
      let coords: { lat?: number; lng?: number } = {};
      if (typeof navigator !== 'undefined' && navigator.geolocation) {
        coords = await new Promise<{ lat?: number; lng?: number }>((resolve) => {
          navigator.geolocation.getCurrentPosition(
            (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
            () => resolve({}),
            { timeout: 2500 }
          );
        });
      }
      await apiFetch('/api/field/gps', {
        method: 'POST',
        body: JSON.stringify({
          ...coords,
          simulate_advance: !coords.lat,
        }),
      });
      await loadTasks();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update crew GPS');
    } finally {
      setPingingGps(false);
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
      form.append('capture_mode', captureModes[report.id] || 'camera');
      const res = await apiFetch<{
        report: CivicReport;
        verification: VerificationAnalysis | null;
        after_photo_forensics?: PhotoForensics;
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
          authenticity_score: res.after_photo_forensics?.authenticity_score,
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
    <div className="mx-auto max-w-5xl space-y-6 px-4 pt-24 pb-28 sm:px-6 md:pb-12">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-900/10 pb-5 sm:flex-row sm:items-end">
        <div>
          <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-[#ff4f00]">
            [ Field Execution ] Multi-City Crew Console
          </span>
          <h1 className="mt-1.5 font-display text-3xl font-bold text-slate-950 sm:text-4xl">
            Field <span className="text-[#0b2b26]">ops</span>
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Live work orders across Bengaluru, Pune &amp; Indore with post-repair AI photo verification.
          </p>
          <div className="ios-seg-track mt-3 inline-flex flex-wrap items-center gap-0.5">
            <button
              type="button"
              onClick={() => setCityFilter('all')}
              className={`cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition ${
                cityFilter === 'all' ? 'ios-seg-active' : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              All 3 Cities
            </button>
            {CITIES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setCityFilter(c.id)}
                className={`cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition ${
                  cityFilter === c.id ? 'ios-seg-active' : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                {c.name}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {user?.role !== 'field_worker' && user?.role !== 'authority' && (
            <Link href="/login?next=/field" className="vg-btn-glass text-xs">
              <HardHat className="h-3.5 w-3.5 text-[#ff4f00]" />
              Field Engineer Sign-In
            </Link>
          )}
          <div className="ios-seg-track flex p-1">
            <button
              type="button"
              onClick={() => setScope('mine')}
              className={`cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition ${
                scope === 'mine' ? 'ios-seg-active' : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              My queue
            </button>
            <button
              type="button"
              onClick={() => setScope('all')}
              className={`cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition ${
                scope === 'all' ? 'ios-seg-active' : 'text-slate-600 hover:text-slate-950'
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
          className="vg-panel-strong border-rose-500/35 bg-rose-50 px-5 py-3.5 text-sm font-medium text-rose-800"
        >
          {error}
        </div>
      )}

      {lastSubmitted && (
        <div
          role="status"
          className="spruce-deck flex flex-wrap items-center justify-between gap-4 border-emerald-400/35 p-5"
        >
          <div className="space-y-1">
            <p className="text-sm font-semibold text-white">
              Verified {lastSubmitted.ticket_code} ·{' '}
              <span className="font-mono text-emerald-300">Score {lastSubmitted.score}/100</span>{' '}
              <span className="font-mono text-xs text-emerald-100/70">
                (Delta {lastSubmitted.delta}%
                {lastSubmitted.authenticity_score != null
                  ? ` · Forensics ${lastSubmitted.authenticity_score}/100`
                  : ''}
                )
              </span>
            </p>
            <p className="text-xs text-emerald-100/80">{lastSubmitted.verdict}</p>
          </div>
          <Link href={`/reports/${lastSubmitted.id}`} className="vg-btn-primary min-h-9 px-4 text-xs">
            Inspect slider
          </Link>
        </div>
      )}

      {/* Optimized Morning Crew Route & Live Duty GPS Telemetry (#08 Spruce Deck) */}
      {routePlan && routePlan.stops.length > 0 && (
        <section className="spruce-deck space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/14 pb-3.5">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Route className="h-4 w-4 text-[#22d3ee]" />
                <h2 className="text-sm font-bold text-white">
                  Urgency-Weighted Morning Crew Route ({routePlan.stops.length} Stops ·{' '}
                  {routePlan.total_distance_km} km)
                </h2>
                {routePlan.fuel_saved_pct > 0 && (
                  <span className="rounded-full bg-emerald-400/20 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
                    -{routePlan.distance_saved_km} km / {routePlan.fuel_saved_pct}% fuel saved
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-emerald-100/70">
                Drive time: {routePlan.estimated_drive_minutes}m · Total BoQ on-site repair:{' '}
                {routePlan.estimated_repair_hours}h · Active GPS units: {crews.length}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={pingingGps}
                onClick={handleBroadcastGps}
                className="vg-btn-glass min-h-8 px-3 text-xs text-[#22d3ee]"
              >
                <Radio className={`h-3.5 w-3.5 ${pingingGps ? 'animate-pulse' : ''}`} />
                {pingingGps ? 'Broadcasting…' : 'Broadcast Duty GPS'}
              </button>
              {routePlan.google_maps_url && (
                <a
                  href={routePlan.google_maps_url}
                  target="_blank"
                  rel="noreferrer"
                  className="vg-btn-primary min-h-8 px-3.5 text-xs"
                >
                  <Navigation className="h-3.5 w-3.5" />
                  Multi-Stop Navigation
                </a>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="space-y-2 lg:col-span-7">
              {routePlan.stops.map((st) => (
                <div
                  key={st.report_id}
                  className="oled-screen flex flex-col gap-2 px-3.5 py-3 text-xs sm:flex-row sm:items-center sm:justify-between sm:gap-3"
                >
                  <div className="flex min-w-0 items-start gap-2.5 sm:items-center">
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#ff4f00] font-mono text-[11px] font-bold text-white sm:mt-0">
                      {st.stop_number}
                    </span>
                    <div className="min-w-0">
                      <Link
                        href={`/reports/${st.report_id}`}
                        className="font-mono text-[11px] text-[#22d3ee] hover:underline"
                      >
                        {st.ticket_code} · {st.ward_name}
                      </Link>
                      <p className="font-semibold leading-snug text-white">{st.title}</p>
                      <p className="mt-0.5 text-[11px] leading-snug text-slate-300">{st.equipment_needed}</p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center justify-between gap-3 border-t border-white/10 pt-2 pl-8 font-mono text-[11px] sm:block sm:border-t-0 sm:pt-0 sm:pl-0 sm:text-right">
                    <p className="text-white">
                      +{st.leg_distance_km} km ({st.leg_drive_minutes}m)
                    </p>
                    <p className="text-slate-400">{st.estimated_repair_hours}h repair</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="lg:col-span-5">
              <CivicMap
                reports={actionable.slice(0, 8)}
                crewLocations={crews}
                routeWaypoints={routePlan.waypoints}
                showHotspots={false}
                center={routePlan.waypoints[0] || [12.9615, 77.6387]}
                zoom={12}
                heightClass="h-56"
              />
            </div>
          </div>
        </section>
      )}

      <div className="space-y-5">
        {loadingTasks ? (
          <div className="vg-panel p-10 text-center text-sm text-slate-500">
            Syncing multi-city field work orders…
          </div>
        ) : actionable.length === 0 ? (
          <div className="vg-panel p-10 text-center">
            <CheckCircle2 className="mx-auto h-7 w-7 text-emerald-600" />
            <p className="mt-3 text-sm font-bold text-slate-900">No pending tasks in this queue.</p>
            <p className="mt-1 text-xs text-slate-500">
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
                      <div className="relative h-52 overflow-hidden rounded-2xl border border-slate-900/12">
                        <span className="spatial-glass absolute top-3 left-3 rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-white">
                          Before
                        </span>
                        <img src={beforeSrc} alt={r.title} className="compare-img" />
                      </div>
                    )}
                    <div className="vg-cell flex items-center justify-between px-3.5 py-2.5 text-xs">
                      <span className="flex items-center gap-1.5 font-mono font-semibold text-[#0b2b26]">
                        <MapPin className="h-3.5 w-3.5 text-[#ff4f00]" />
                        {r.lat.toFixed(4)}, {r.lng.toFixed(4)}
                      </span>
                      <a
                        href={`https://www.openstreetmap.org/?mlat=${r.lat}&mlon=${r.lng}#map=16/${r.lat}/${r.lng}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-slate-700 hover:text-[#ff4f00]"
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
                          className="font-mono text-xs font-bold text-[#ff4f00] hover:underline"
                        >
                          {r.ticket_code} · {r.ward_name}
                        </Link>
                        <div className="flex items-center gap-2">
                          <SeverityBadge severity={r.severity} />
                          <StatusBadge status={r.status} />
                        </div>
                      </div>
                      <h2 className="mt-2 text-lg font-bold text-slate-900">{r.title}</h2>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600">{r.description}</p>
                      <p className="mt-2 text-xs text-slate-500">
                        {r.address} · Assigned to {r.assigned_worker_name || 'Unassigned'} ·{' '}
                        {formatRelativeTime(r.created_at)}
                      </p>
                    </div>

                    <div className="vg-cell space-y-3 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900">Resolution upload</span>
                        {r.status !== 'in_progress' && (
                          <button
                            type="button"
                            disabled={busyId === r.id}
                            onClick={() => handleStartWork(r.id)}
                            className="vg-btn-glass min-h-8 px-3 text-xs"
                          >
                            <Play className="h-3 w-3 text-[#ff4f00]" />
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
                          <Camera className="h-3.5 w-3.5 text-[#0b2b26]" />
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
                              setCaptureModes((prev) => ({ ...prev, [r.id]: 'camera' }));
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
        <section className="space-y-3 border-t border-slate-900/10 pt-6">
          <h2 className="text-base font-bold text-slate-900">
            Submitted resolutions ({recentlySubmitted.length})
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {recentlySubmitted.map((r) => (
              <Link
                key={r.id}
                href={`/reports/${r.id}`}
                className="vg-panel flex items-center justify-between gap-3 p-4 transition hover:border-slate-900/25"
              >
                <div className="min-w-0">
                  <p className="font-mono text-xs font-bold text-[#0b2b26]">
                    {r.ticket_code} · {CATEGORY_LABELS[r.category]}
                  </p>
                  <p className="mt-0.5 truncate text-sm font-semibold text-slate-900">{r.title}</p>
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
