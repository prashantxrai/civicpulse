'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Camera,
  ChevronRight,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  ThumbsUp,
} from 'lucide-react';
import { CivicFlythrough } from '@/components/CivicFlythrough';
import { CivicMap } from '@/components/CivicMap';
import { SeverityBadge, StatusBadge } from '@/components/StatusBadge';
import {
  apiFetch,
  CATEGORY_LABELS,
  formatRelativeTime,
  mediaUrl,
  type AnalyticsPayload,
  type CivicReport,
  type Hotspot,
  type WardMetrics,
} from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { CITIES, getCityConfig, type CityId } from '@/lib/cities';

export default function HomePage() {
  const { user } = useAuth();

  const [reports, setReports] = useState<CivicReport[]>([]);
  const [hotspots, setHotspots] = useState<Hotspot[]>([]);
  const [wards, setWards] = useState<WardMetrics[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);

  const [category, setCategory] = useState('all');
  const [severity, setSeverity] = useState('all');
  const [status, setStatus] = useState('all');
  const [activeCity, setActiveCity] = useState<CityId>('bengaluru');
  const [wardId, setWardId] = useState('all');
  const [search, setSearch] = useState('');
  const [showHotspots, setShowHotspots] = useState(true);
  const [showWards, setShowWards] = useState(false);
  const [panelTab, setPanelTab] = useState<'incidents' | 'hotspots'>('incidents');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [upvotingId, setUpvotingId] = useState<string | null>(null);
  const [feedMode, setFeedMode] = useState<'all' | 'urgent' | 'verified'>('all');
  const fetchSeqRef = React.useRef(0);

  const cityConfig = getCityConfig(activeCity);

  const handleCityChange = (nextCity: CityId) => {
    if (nextCity === activeCity) return;
    setActiveCity(nextCity);
    setWardId('all');
    setSelectedReportId(null);
    setReports([]);
    setAnalytics(null);
    setHotspots([]);
    setWards([]);
    setLoading(true);
  };

  const loadData = useCallback(async () => {
    const seq = ++fetchSeqRef.current;
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      qs.set('city', activeCity);
      if (category !== 'all') qs.set('category', category);
      if (severity !== 'all') qs.set('severity', severity);
      if (status !== 'all') qs.set('status', status);
      if (wardId !== 'all') qs.set('ward_id', wardId);
      if (search.trim()) qs.set('search', search.trim());

      const [repRes, wardRes, anaRes] = await Promise.all([
        apiFetch<{ reports: CivicReport[] }>(`/api/reports?${qs.toString()}`),
        apiFetch<{ wards: WardMetrics[] }>(`/api/gis/wards?city=${activeCity}`),
        apiFetch<AnalyticsPayload>(`/api/gis/analytics?city=${activeCity}`),
      ]);
      if (seq !== fetchSeqRef.current) return;
      setReports(repRes.reports);
      setWards(wardRes.wards);
      setAnalytics(anaRes);
      setHotspots(anaRes.hotspots);
    } catch (err) {
      if (seq !== fetchSeqRef.current) return;
      console.error('Failed loading GIS dashboard:', err);
    } finally {
      if (seq === fetchSeqRef.current) setLoading(false);
    }
  }, [activeCity, category, severity, status, wardId, search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleUpvote = async (e: React.MouseEvent, reportId: string) => {
    e.preventDefault();
    e.stopPropagation();
    if (!user) return;
    setUpvotingId(reportId);
    try {
      const res = await apiFetch<{ report: CivicReport }>(`/api/reports/${reportId}/upvote`, {
        method: 'POST',
      });
      setReports((prev) => prev.map((r) => (r.id === reportId ? res.report : r)));
    } catch (err) {
      console.error(err);
    } finally {
      setUpvotingId(null);
    }
  };

  const summary = analytics?.summary;
  const activeFilterCount = [category, severity, status, wardId].filter((v) => v !== 'all').length;

  const feedReports = reports.filter((r) => {
    if (feedMode === 'urgent') return r.is_urgent || r.severity === 'critical';
    if (feedMode === 'verified') return r.status === 'verified_resolved';
    return true;
  });

  return (
    <div className="min-h-screen bg-[#f4f7f6] text-slate-900">
      <CivicFlythrough
        activeCity={activeCity}
        onSelectCity={handleCityChange}
        analytics={analytics}
        wardsCount={wards.length}
        reports={reports}
        loading={loading}
      />

      {/* COMPACT BOTANICAL SPRUCE TELEMETRY STRIP ABOVE GIS STAGE */}
      <section className="mx-auto max-w-[1440px] px-4 pt-2 pb-5 sm:px-6 lg:px-8">
        <div className="spruce-deck flex flex-wrap items-center justify-between gap-4 px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[#22d3ee]">
              <span className="radar-dot h-2 w-2 rounded-full bg-emerald-400" />
              {cityConfig.name} ({cityConfig.authority}) · {hotspots.length}{' '}
              {hotspots.length === 1 ? 'Hotspot' : 'Hotspots'}
            </span>
            <span className="hidden h-4 w-px bg-white/15 sm:inline-block" />
            <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-emerald-50/85">
              <span>
                <strong className="text-white">{summary?.open_reports ?? 0}</strong> open
              </span>
              <span className="text-white/30">·</span>
              <span>
                <strong className="text-[#ff6b2b]">{summary?.urgent_open ?? 0}</strong> urgent
              </span>
              <span className="text-white/30">·</span>
              <span>
                <strong className="text-[#22d3ee]">
                  ₹{(analytics?.roi?.truck_rolls_saved_inr ?? 0).toLocaleString('en-IN')}
                </strong>{' '}
                saved
              </span>
              <span className="text-white/30">·</span>
              <span>
                <strong className="text-emerald-300">
                  ₹{(analytics?.roi?.frozen_payouts_inr ?? 0).toLocaleString('en-IN')}
                </strong>{' '}
                escrow frozen
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Switch active city map">
            {CITIES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => handleCityChange(c.id)}
                className={`cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition ${
                  activeCity === c.id
                    ? 'bg-[#ff4f00] text-white shadow-sm'
                    : 'border border-white/15 bg-white/[0.06] text-emerald-100/80 hover:bg-white/15 hover:text-white'
                }`}
              >
                {c.name} · {c.authority}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* INTERACTIVE LIVE GIS MAP STAGE */}
      <section
        id="live-map"
        className="relative h-[min(86dvh,840px)] min-h-[640px] w-full scroll-mt-20 overflow-hidden border-y border-slate-900/12"
      >
        <div className="fullbleed-map absolute inset-0">
          <CivicMap
            reports={reports}
            hotspots={hotspots}
            wards={wards}
            center={cityConfig.center}
            zoom={cityConfig.zoom}
            showHotspots={showHotspots}
            showWards={showWards}
            selectedReportId={selectedReportId}
            onSelectReport={(r) => setSelectedReportId(r.id)}
            heightClass="h-full"
            roundedClass="rounded-none border-0"
          />
        </div>

        {/* Floating Porcelain Hardware Issue & Hotspot Sheet */}
        <aside className="vg-panel pointer-events-auto absolute top-6 bottom-6 left-4 z-20 hidden w-[320px] flex-col overflow-hidden md:flex lg:left-6 lg:w-[388px]">
          <div className="flex justify-center pt-2.5 pb-1" aria-hidden="true">
            <span className="h-1 w-9 rounded-full bg-slate-900/15" />
          </div>

          <div className="flex items-center justify-between gap-3 border-b border-slate-900/10 px-5 pt-2 pb-3.5">
            <div>
              <h2 className="font-display text-[20px] font-bold uppercase text-slate-950">Live Map</h2>
              <p className="text-xs text-slate-500">
                {cityConfig.name} ({cityConfig.authority}) · {reports.length} plotted pins
              </p>
            </div>
            <Link href="/report" className="vg-btn-primary min-h-9 px-4 text-xs">
              <Plus className="h-3.5 w-3.5" />
              Report
            </Link>
          </div>

          <div className="space-y-2.5 border-b border-slate-900/10 px-4 py-3">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-500"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={`Search ${cityConfig.name} issues…`}
                  aria-label="Search civic reports"
                  className="vg-input vg-input-search min-h-9 py-1.5 text-xs"
                />
              </div>
              <button
                type="button"
                onClick={() => setFiltersOpen((v) => !v)}
                aria-label="Toggle filters"
                className={`vg-btn-glass min-h-9 px-3 text-xs ${
                  filtersOpen || activeFilterCount > 0 ? 'vg-btn-glass-active' : ''
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                {activeFilterCount > 0 && <span className="font-mono">{activeFilterCount}</span>}
              </button>
            </div>

            {filtersOpen && (
              <div className="grid grid-cols-2 gap-2 pt-1">
                <select
                  aria-label="Filter by category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="vg-select min-h-8 py-1 text-xs"
                >
                  <option value="all">All categories</option>
                  {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Filter by severity"
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value)}
                  className="vg-select min-h-8 py-1 text-xs"
                >
                  <option value="all">All severities</option>
                  <option value="critical">Critical</option>
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
                <select
                  aria-label="Filter by ward"
                  value={wardId}
                  onChange={(e) => setWardId(e.target.value)}
                  className="vg-select min-h-8 py-1 text-xs"
                >
                  <option value="all">All wards</option>
                  {wards.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({w.open_reports})
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Filter by status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  className="vg-select min-h-8 py-1 text-xs"
                >
                  <option value="all">All statuses</option>
                  <option value="reported">Reported</option>
                  <option value="triaged">AI triaged</option>
                  <option value="assigned">Assigned</option>
                  <option value="in_progress">In progress</option>
                  <option value="resolved_pending_verification">Awaiting review</option>
                  <option value="verified_resolved">Verified resolved</option>
                </select>
              </div>
            )}

            <div className="ios-seg-track grid grid-cols-2">
              <button
                type="button"
                onClick={() => setPanelTab('incidents')}
                className={`cursor-pointer rounded-full py-1.5 text-xs font-semibold transition ${
                  panelTab === 'incidents' ? 'ios-seg-active' : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                Incidents ({reports.length})
              </button>
              <button
                type="button"
                onClick={() => setPanelTab('hotspots')}
                className={`cursor-pointer rounded-full py-1.5 text-xs font-semibold transition ${
                  panelTab === 'hotspots' ? 'ios-seg-active' : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                Hotspots ({hotspots.length})
              </button>
            </div>
          </div>

          <div className="vg-scroll flex-1 divide-y divide-slate-900/8 overflow-y-auto">
            {panelTab === 'incidents' ? (
              reports.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  No reports match current filters.
                </div>
              ) : (
                reports.map((r) => {
                  const thumb = mediaUrl(r.image_url);
                  const active = selectedReportId === r.id;
                  return (
                    <Link
                      key={r.id}
                      href={`/reports/${r.id}`}
                      onMouseEnter={() => setSelectedReportId(r.id)}
                      className={`flex items-center gap-3 px-4 py-3 transition ${
                        active ? 'bg-orange-50' : 'hover:bg-slate-50'
                      }`}
                    >
                      {thumb && (
                        <img
                          src={thumb}
                          alt={r.title}
                          className="h-14 w-16 shrink-0 rounded-xl border border-slate-900/10 object-cover shadow-xs"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] font-bold text-[#ff4f00]">
                            {r.ticket_code}
                          </span>
                          <span className="font-mono text-[10px] text-slate-500">
                            {formatRelativeTime(r.created_at)}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-[13px] font-semibold text-slate-900">
                          {r.title}
                        </p>
                        <div className="mt-1.5 flex items-center justify-between gap-2">
                          <SeverityBadge severity={r.severity} />
                          <button
                            type="button"
                            disabled={upvotingId === r.id}
                            onClick={(e) => handleUpvote(e, r.id)}
                            aria-label={`Upvote ${r.ticket_code}`}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-slate-900/12 bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-700 transition hover:bg-slate-200"
                          >
                            <ThumbsUp className="h-2.5 w-2.5" />
                            {r.upvotes}
                          </button>
                        </div>
                      </div>
                      <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
                    </Link>
                  );
                })
              )
            ) : (
              hotspots.map((hs) => (
                <button
                  key={hs.cluster_id}
                  type="button"
                  onClick={() => {
                    setWardId(hs.ward_id);
                    setPanelTab('incidents');
                  }}
                  className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3.5 text-left transition hover:bg-slate-50"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-slate-900">{hs.ward_name}</span>
                      <span
                        className={`font-mono text-xs font-bold ${
                          hs.risk_level === 'critical' ? 'text-rose-600' : 'text-[#ff4f00]'
                        }`}
                      >
                        {hs.cluster_id} · {hs.avg_urgency}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-600">
                      {hs.issue_count} open issues ·{' '}
                      {CATEGORY_LABELS[hs.dominant_category] || hs.dominant_category}
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                      Radius {hs.radius_meters} m
                    </p>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
                </button>
              ))
            )}
          </div>
        </aside>

        {/* Layer Toggles & Legend Dock (top-left on mobile to clear bottom nav dock & top-right zoom controls) */}
        <div className="pointer-events-auto absolute top-4 left-4 z-20 flex flex-wrap items-center justify-end gap-2 md:top-auto md:right-4 md:bottom-6 md:left-auto lg:right-6">
          <div className="vg-pill hidden items-center gap-3.5 px-4 py-2 text-[11px] font-semibold text-slate-700 lg:flex">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-600" /> Critical
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#ff4f00]" /> High
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-sky-600" /> Medium
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" /> Resolved
            </span>
          </div>

          <div className="vg-pill flex items-center gap-1 p-1">
            <button
              type="button"
              onClick={() => setShowHotspots((v) => !v)}
              className={`cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                showHotspots ? 'bg-[#0b2b26] text-white' : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              Hotspots
            </button>
            <button
              type="button"
              onClick={() => setShowWards((v) => !v)}
              className={`cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                showWards ? 'bg-[#0b2b26] text-white' : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              Wards
            </button>
            <button
              type="button"
              onClick={loadData}
              aria-label="Sync map data"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-slate-700 transition hover:bg-slate-200/70"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
      </section>

      {/* TRACKED COMMUNITY REPORTS LEDGER GRID */}
      <section
        id="reports-feed"
        className="mx-auto max-w-[1440px] scroll-mt-20 space-y-6 px-4 pt-14 pb-28 sm:px-6 md:pb-16 lg:px-8"
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-[#ff4f00]">
              [ 02 ] Verified Field Ledger
            </span>
            <h2 className="mt-1.5 font-display text-3xl font-bold uppercase text-slate-950">
              Tracked <span className="text-[#0b2b26]">Incidents</span> &amp; Proof
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              {feedReports.length} of {reports.length} {cityConfig.name} civic reports, ranked by AI urgency.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="ios-seg-track flex items-center">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'urgent', label: 'Critical' },
                  { id: 'verified', label: 'Verified' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFeedMode(tab.id)}
                  className={`cursor-pointer rounded-full px-3.5 py-1 text-xs font-semibold transition ${
                    feedMode === tab.id ? 'ios-seg-active' : 'text-slate-600 hover:text-slate-950'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            {wardId !== 'all' && (
              <button
                type="button"
                onClick={() => setWardId('all')}
                className="vg-btn-glass text-xs"
              >
                Clear ward filter
              </button>
            )}
            <Link href="/dashboard" className="vg-btn-glass text-xs">
              Authority console
            </Link>
            <Link href="/report" className="vg-btn-primary min-h-9 px-4 text-xs">
              <Camera className="h-3.5 w-3.5" />
              Report issue
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {feedReports.map((r) => {
            const imgSrc = mediaUrl(r.image_url);
            return (
              <div
                key={r.id}
                className="vg-panel group overflow-hidden transition duration-200 hover:-translate-y-0.5 hover:border-slate-900/20"
              >
                <Link href={`/reports/${r.id}`} className="flex h-full flex-col">
                  <div className="relative h-48 w-full overflow-hidden bg-slate-200">
                    {imgSrc && (
                      <img
                        src={imgSrc}
                        alt={r.title}
                        className="h-full w-full object-cover transition duration-500 ease-out group-hover:scale-[1.05]"
                      />
                    )}
                    <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-slate-950/60 to-transparent" />
                    <div className="absolute top-3 left-3 flex items-center gap-1.5">
                      <SeverityBadge severity={r.severity} />
                      {r.warranty_breach && (
                        <span className="rounded-full border border-rose-400/50 bg-rose-600/90 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur-md">
                          Warranty Hold
                        </span>
                      )}
                    </div>
                    <span className="spatial-glass absolute top-3 right-3 rounded-full px-2.5 py-0.5 font-mono text-[11px] font-bold text-white">
                      {r.urgency_score}
                    </span>
                    <span className="vg-pill absolute right-3 bottom-3 inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-semibold text-slate-900 opacity-0 transition group-hover:opacity-100">
                      Inspect proof <ArrowRight className="h-3 w-3 text-[#ff4f00]" />
                    </span>
                  </div>

                  <div className="flex flex-1 flex-col p-5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono font-bold text-[#ff4f00]">{r.ticket_code}</span>
                      <span className="font-medium text-slate-500">{r.ward_name}</span>
                    </div>
                    <h3 className="mt-2 line-clamp-2 text-base font-bold text-slate-900 group-hover:text-[#0b2b26]">
                      {r.title}
                    </h3>
                    <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-600">
                      {r.description}
                    </p>
                    <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-900/8 pt-3.5">
                      <StatusBadge status={r.status} />
                      <span className="font-mono text-xs font-semibold text-slate-600">
                        {r.upvotes} votes
                      </span>
                    </div>
                  </div>
                </Link>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
