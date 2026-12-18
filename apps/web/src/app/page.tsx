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
import { AnimatedCounter } from '@/components/AnimatedCounter';
import { CityCorridorMarquee } from '@/components/CityCorridorMarquee';
import { CivicFlythrough } from '@/components/CivicFlythrough';
import { CivicMap } from '@/components/CivicMap';
import { ClosingStageBanner } from '@/components/ClosingStageBanner';
import { LiveBackendWorkbench } from '@/components/LiveBackendWorkbench';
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

  const cityConfig = getCityConfig(activeCity);

  const handleCityChange = (nextCity: CityId) => {
    if (nextCity === activeCity) return;
    setActiveCity(nextCity);
    setWardId('all');
    setSelectedReportId(null);
  };

  const loadData = useCallback(async () => {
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
      setReports(repRes.reports);
      setWards(wardRes.wards);
      setAnalytics(anaRes);
      setHotspots(anaRes.hotspots);
    } catch (err) {
      console.error('Failed loading GIS dashboard:', err);
    } finally {
      setLoading(false);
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
    <div className="min-h-screen bg-[#150b04]">
      {/* ACT 1: 5-STAGE 3D CORRIDOR TO OVERHEAD CITY FLYTHROUGH */}
      <CivicFlythrough
        activeCity={activeCity}
        onSelectCity={handleCityChange}
        analytics={analytics}
        wardsCount={wards.length}
      />

      {/* ACT 2: CORRIDOR MARQUEE + TELEMETRY & ROI STRIP */}
      <CityCorridorMarquee />

      <section
        id="how-it-works"
        className="mx-auto max-w-[1440px] scroll-mt-20 space-y-5 px-5 py-16 sm:px-8"
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#e8b48a]">
              [ 02 ] Live Municipal Telemetry · {cityConfig.name} ({cityConfig.authority})
            </span>
            <h2 className="mt-2 font-display text-2xl font-extrabold uppercase text-white sm:text-3xl">
              REAL-TIME ROI &amp; <span className="text-[#e8b48a]">WARRANTY AUDITS</span>
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Switch telemetry city">
            {CITIES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => handleCityChange(c.id)}
                className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  activeCity === c.id
                    ? 'bg-[#e8b48a] text-[#2a1406]'
                    : 'border border-[#e8b48a]/25 bg-white/[0.04] text-white/75 hover:border-[#e8b48a]/60 hover:text-white'
                }`}
              >
                {c.name} · {c.authority}
              </button>
            ))}
          </div>
        </div>

        <div className="copper-surface grid grid-cols-2 divide-y divide-[#e8b48a]/15 md:grid-cols-4 md:divide-x md:divide-y-0">
          <div className="px-6 py-5">
            <p className="text-xs text-white/60">Open civic issues</p>
            <p className="mt-1 font-mono text-3xl font-semibold text-white">
              <AnimatedCounter value={summary?.open_reports} />
            </p>
            <p className="mt-0.5 text-xs text-white/55">
              {summary?.unassigned_queue ?? 0} awaiting field dispatch
            </p>
          </div>
          <div className="px-6 py-5">
            <p className="text-xs text-white/60">Urgent hazards</p>
            <p className="mt-1 font-mono text-3xl font-semibold text-[#ff453a]">
              <AnimatedCounter value={summary?.urgent_open} />
            </p>
            <p className="mt-0.5 text-xs text-white/55">Under 12h SLA escalation</p>
          </div>
          <div className="px-6 py-5">
            <p className="text-xs text-white/60">Duplicate dispatches avoided</p>
            <p className="mt-1 font-mono text-3xl font-semibold text-[#e8b48a]">
              ₹{(analytics?.roi?.truck_rolls_saved_inr ?? 0).toLocaleString('en-IN')}
            </p>
            <p className="mt-0.5 text-xs text-white/55">
              {analytics?.roi?.duplicates_prevented ?? 0} clustered across {wards.length || 8} wards
            </p>
          </div>
          <div className="px-6 py-5">
            <p className="text-xs text-white/60">Warranty escrow holds</p>
            <p className="mt-1 font-mono text-3xl font-semibold text-[#30d158]">
              ₹{(analytics?.roi?.frozen_payouts_inr ?? 0).toLocaleString('en-IN')}
            </p>
            <p className="mt-0.5 text-xs text-white/55">
              {analytics?.roi?.warranty_breaches ?? 0} repeat-defect freeze alert(s)
            </p>
          </div>
        </div>
      </section>

      {/* ACT 3: FULL-BLEED INTERACTIVE LIVE GIS MAP STAGE */}
      <section
        id="live-map"
        className="relative h-[min(92dvh,880px)] min-h-[700px] w-full scroll-mt-0 overflow-hidden border-y border-[#e8b48a]/18"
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

        {/* Top-Right Copper GIS Telemetry HUD Strip */}
        <div className="copper-glass pointer-events-auto absolute top-20 right-16 z-20 hidden w-fit items-center gap-4 rounded-full px-4 py-2 text-xs lg:flex">
          <span className="inline-flex items-center gap-2 font-mono text-[11px] text-white/90">
            <span className="radar-dot h-2 w-2 rounded-full bg-[#30d158]" />
            {cityConfig.authority} LIVE GIS
          </span>
          <span className="h-3.5 w-px bg-[#e8b48a]/25" />
          <span className="font-mono text-[11px] text-[#e8b48a]">
            {hotspots.length} DBSCAN clusters
          </span>
          <span className="h-3.5 w-px bg-[#e8b48a]/25" />
          <span className="font-mono text-[11px] text-white/80">
            Avg urgency {summary?.avg_urgency ?? 0}/100
          </span>
        </div>

        {/* Floating Copper Glass Issue & Hotspot Sheet */}
        <aside className="vg-panel pointer-events-auto absolute top-20 bottom-6 left-4 z-20 hidden w-[392px] flex-col overflow-hidden md:flex lg:left-6">
          <div className="flex justify-center pt-2.5 pb-1" aria-hidden="true">
            <span className="h-1 w-9 rounded-full bg-[#e8b48a]/35" />
          </div>

          <div className="flex items-center justify-between gap-3 border-b border-[#e8b48a]/15 px-5 pt-2 pb-3.5">
            <div>
              <h2 className="font-display text-[20px] font-bold uppercase text-white">Live Map</h2>
              <p className="text-xs text-white/65">
                {cityConfig.name} ({cityConfig.authority}) · {reports.length} plotted pins
              </p>
            </div>
            <Link href="/report" className="vg-btn-primary min-h-9 px-4 text-xs">
              <Plus className="h-3.5 w-3.5" />
              Report
            </Link>
          </div>

          <div className="space-y-2.5 border-b border-[#e8b48a]/15 px-4 py-3">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3.5 h-3.5 w-3.5 -translate-y-1/2 text-white/50"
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
                className={`cursor-pointer rounded-full py-1.5 text-xs font-medium transition ${
                  panelTab === 'incidents' ? 'ios-seg-active' : 'text-white/65 hover:text-white'
                }`}
              >
                Incidents ({reports.length})
              </button>
              <button
                type="button"
                onClick={() => setPanelTab('hotspots')}
                className={`cursor-pointer rounded-full py-1.5 text-xs font-medium transition ${
                  panelTab === 'hotspots' ? 'ios-seg-active' : 'text-white/65 hover:text-white'
                }`}
              >
                Hotspots ({hotspots.length})
              </button>
            </div>
          </div>

          <div className="vg-scroll flex-1 overflow-y-auto divide-y divide-[#e8b48a]/12">
            {panelTab === 'incidents' ? (
              reports.length === 0 ? (
                <div className="p-8 text-center text-xs text-white/60">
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
                        active ? 'bg-[#e8b48a]/14' : 'hover:bg-white/[0.06]'
                      }`}
                    >
                      {thumb && (
                        <img
                          src={thumb}
                          alt={r.title}
                          className="h-14 w-16 shrink-0 rounded-2xl border border-[#e8b48a]/25 object-cover shadow-sm"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] text-[#e8b48a]">
                            {r.ticket_code}
                          </span>
                          <span className="font-mono text-[10px] text-white/50">
                            {formatRelativeTime(r.created_at)}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-[13px] font-medium text-white">
                          {r.title}
                        </p>
                        <div className="mt-1.5 flex items-center justify-between gap-2">
                          <SeverityBadge severity={r.severity} />
                          <button
                            type="button"
                            disabled={upvotingId === r.id}
                            onClick={(e) => handleUpvote(e, r.id)}
                            aria-label={`Upvote ${r.ticket_code}`}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#e8b48a]/25 bg-white/8 px-2 py-0.5 font-mono text-[10px] text-white/90 transition hover:bg-white/15"
                          >
                            <ThumbsUp className="h-2.5 w-2.5" />
                            {r.upvotes}
                          </button>
                        </div>
                      </div>
                      <ChevronRight className="h-4 w-4 shrink-0 text-white/35" aria-hidden="true" />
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
                  className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3.5 text-left transition hover:bg-white/[0.08]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-white">{hs.ward_name}</span>
                      <span
                        className={`font-mono text-xs ${
                          hs.risk_level === 'critical' ? 'text-[#ff453a]' : 'text-[#e8b48a]'
                        }`}
                      >
                        {hs.cluster_id} · {hs.avg_urgency}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-white/75">
                      {hs.issue_count} open issues ·{' '}
                      {CATEGORY_LABELS[hs.dominant_category] || hs.dominant_category}
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] text-white/50">
                      Radius {hs.radius_meters} m
                    </p>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-white/35" aria-hidden="true" />
                </button>
              ))
            )}
          </div>
        </aside>

        {/* Bottom-Right Map Layer & Legend Dock */}
        <div className="pointer-events-auto absolute right-4 bottom-6 z-20 flex flex-wrap items-center justify-end gap-2 lg:right-6">
          <div className="vg-pill hidden items-center gap-3.5 px-4 py-2 text-[11px] font-medium text-white/85 sm:flex">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#ff453a]" /> Critical
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#ff9f0a]" /> High
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#e8b48a]" /> Medium
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#30d158]" /> Resolved
            </span>
          </div>

          <div className="vg-pill flex items-center gap-1 p-1">
            <button
              type="button"
              onClick={() => setShowHotspots((v) => !v)}
              className={`cursor-pointer rounded-full px-3 py-1.5 text-xs font-medium transition ${
                showHotspots ? 'ios-seg-active' : 'text-white/65 hover:text-white'
              }`}
            >
              Hotspots
            </button>
            <button
              type="button"
              onClick={() => setShowWards((v) => !v)}
              className={`cursor-pointer rounded-full px-3 py-1.5 text-xs font-medium transition ${
                showWards ? 'ios-seg-active' : 'text-white/65 hover:text-white'
              }`}
            >
              Wards
            </button>
            <button
              type="button"
              onClick={loadData}
              aria-label="Sync map data"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-white/80 transition hover:bg-white/15 hover:text-white"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
      </section>

      {/* LIVE FULL-STACK PROTOTYPE WORKBENCH & REAL API DIAGNOSTICS */}
      <LiveBackendWorkbench />

      {/* ACT 4: TRACKED COMMUNITY REPORTS LEDGER GRID */}
      <section
        id="reports-feed"
        className="mx-auto max-w-[1440px] scroll-mt-20 space-y-6 px-5 pt-20 pb-24 sm:px-8 md:pb-16"
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#e8b48a]">
              [ 03 ] Verified Field Ledger
            </span>
            <h2 className="mt-2 font-display text-3xl font-extrabold uppercase text-white">
              TRACKED <span className="text-[#e8b48a]">INCIDENTS</span> &amp; PROOF
            </h2>
            <p className="mt-1 text-sm text-white/65">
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
                  className={`cursor-pointer rounded-full px-3.5 py-1 text-xs font-medium transition ${
                    feedMode === tab.id ? 'ios-seg-active' : 'text-white/65 hover:text-white'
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
                className="copper-surface group overflow-hidden transition-colors duration-200 hover:border-[#e8b48a]/65"
              >
                <Link href={`/reports/${r.id}`} className="flex h-full flex-col">
                  <div className="relative h-48 w-full overflow-hidden">
                    {imgSrc && (
                      <img
                        src={imgSrc}
                        alt={r.title}
                        className="h-full w-full object-cover transition duration-700 ease-out group-hover:scale-[1.06]"
                      />
                    )}
                    <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#150b04]/90 to-transparent" />
                    <div className="absolute top-3 left-3 flex items-center gap-1.5">
                      <SeverityBadge severity={r.severity} />
                      {r.warranty_breach && (
                        <span className="rounded-full border border-rose-400/45 bg-rose-500/85 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur-md">
                          Warranty Hold
                        </span>
                      )}
                    </div>
                    <span className="vg-pill absolute top-3 right-3 px-2.5 py-0.5 font-mono text-[11px] text-white">
                      {r.urgency_score}
                    </span>
                    <span className="ms-mcard-pill absolute right-3 bottom-3" aria-hidden="true">
                      <span className="ms-mcard-pill__label">Inspect proof</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </div>

                  <div className="flex flex-1 flex-col p-5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono text-[#e8b48a]">{r.ticket_code}</span>
                      <span className="text-white/55">{r.ward_name}</span>
                    </div>
                    <h3 className="mt-2 line-clamp-2 text-base font-semibold text-white group-hover:text-[#e8b48a]">
                      {r.title}
                    </h3>
                    <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-white/65">
                      {r.description}
                    </p>
                    <div className="mt-auto flex items-center justify-between gap-2 border-t border-[#e8b48a]/15 pt-3.5 mt-4">
                      <StatusBadge status={r.status} />
                      <span className="font-mono text-xs text-white/60">{r.upvotes} votes</span>
                    </div>
                  </div>
                </Link>
              </div>
            );
          })}
        </div>
      </section>

      {/* ACT 5: CLOSING ARCHITECTURAL OVERHEAD STAGE */}
      <ClosingStageBanner />
    </div>
  );
}
