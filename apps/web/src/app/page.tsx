'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Building2,
  Camera,
  CheckCircle2,
  ChevronRight,
  Cpu,
  HardHat,
  MapPin,
  Plus,
  Radar,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
  ThumbsUp,
} from 'lucide-react';
import { AnimatedCounter } from '@/components/AnimatedCounter';
import { CityCorridorMarquee } from '@/components/CityCorridorMarquee';
import { CivicMap } from '@/components/CivicMap';
import { ClosingStageBanner } from '@/components/ClosingStageBanner';
import { HERO_SCENES, HeroMediaStage } from '@/components/HeroMediaStage';
import { LiveLoopMotion } from '@/components/LiveLoopMotion';
import { MagneticWrap } from '@/components/MagneticWrap';
import { ManifestoReveal } from '@/components/ManifestoReveal';
import { SpotlightCard } from '@/components/SpotlightCard';
import { SeverityBadge, StatusBadge } from '@/components/StatusBadge';
import { TiltedGlassCard } from '@/components/TiltedGlassCard';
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

gsap.registerPlugin(useGSAP, ScrollTrigger);

export default function HomePage() {
  const { user } = useAuth();
  const pageRef = useRef<HTMLDivElement | null>(null);
  const heroBgRef = useRef<HTMLImageElement | null>(null);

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
  const [heroSlideIdx, setHeroSlideIdx] = useState(0);
  const [heroSceneIdx, setHeroSceneIdx] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);
  const [feedMode, setFeedMode] = useState<'all' | 'urgent' | 'verified'>('all');
  const activeScene = HERO_SCENES[heroSceneIdx];

  const cityConfig = getCityConfig(activeCity);

  const handleCityChange = (nextCity: CityId) => {
    if (nextCity === activeCity) return;
    setActiveCity(nextCity);
    setWardId('all');
    setSelectedReportId(null);
    setHeroSlideIdx(0);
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

  // Choreographed GSAP entrance + scroll parallax + bento reveal
  useGSAP(
    () => {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

      gsap.from('.hero-stagger', {
        y: 26,
        opacity: 0,
        duration: 0.85,
        stagger: 0.09,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      });

      if (heroBgRef.current) {
        gsap.to(heroBgRef.current, {
          yPercent: 14,
          scale: 1.09,
          ease: 'none',
          scrollTrigger: {
            trigger: '.hero-stage',
            start: 'top top',
            end: 'bottom top',
            scrub: true,
          },
        });
      }

      gsap.from('.bento-reveal', {
        y: 30,
        opacity: 0,
        duration: 0.7,
        stagger: 0.08,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
        scrollTrigger: {
          trigger: '#how-it-works',
          start: 'top 82%',
          once: true,
        },
      });
    },
    { scope: pageRef }
  );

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
  const topIncidents = reports.slice(0, 3);
  const featured = topIncidents[heroSlideIdx % Math.max(1, topIncidents.length)] || null;
  const activeFilterCount = [category, severity, status, wardId].filter((v) => v !== 'all').length;

  useEffect(() => {
    if (heroPaused || topIncidents.length < 2) return;
    const timer = setInterval(() => {
      setHeroSlideIdx((prev) => (prev + 1) % topIncidents.length);
    }, 5500);
    return () => clearInterval(timer);
  }, [heroPaused, topIncidents.length]);

  const feedReports = reports.filter((r) => {
    if (feedMode === 'urgent') return r.is_urgent || r.severity === 'critical';
    if (feedMode === 'verified') return r.status === 'verified_resolved';
    return true;
  });

  const jumpToMapReport = (reportId: string) => {
    setSelectedReportId(reportId);
    const el = document.getElementById('live-map');
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div ref={pageRef} className="min-h-screen">
      {/* ACT 1: CINEMATIC FULL-VIEWPORT MOTION STAGE + LIQUID GLASS */}
      <section className="hero-stage relative flex min-h-[100dvh] w-full flex-col justify-between overflow-hidden bg-[#050811]">
        <HeroMediaStage activeScene={activeScene} heroBgRef={heroBgRef} />

        {/* Hero Main Grid */}
        <div className="relative z-10 mx-auto flex w-full max-w-[1440px] flex-1 items-center px-5 pt-20 pb-6 sm:px-8 sm:pt-28 sm:pb-10">
          <div className="grid w-full grid-cols-1 items-center gap-6 lg:grid-cols-12 lg:gap-10">
            {/* Left Copy & Magnetic Liquid Glass Actions */}
            <div className="space-y-4 sm:space-y-6 lg:col-span-7">
              <div className="hero-stagger flex flex-wrap items-center gap-2.5">
                <span className="vg-pill inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-medium text-white">
                  <span className="radar-dot h-2 w-2 rounded-full bg-[#30d158] shadow-[0_0_10px_#30d158]" />
                  {cityConfig.name} Municipal Intelligence · {cityConfig.authority}
                </span>
                {analytics?.ai_engine.reachable && (
                  <span className="vg-pill inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#64d2ff]">
                    <Cpu className="h-3.5 w-3.5" />
                    AI Vision Online
                  </span>
                )}
              </div>

              <div className="hero-stagger flex flex-wrap items-center gap-1.5" role="group" aria-label="Select city tenant">
                {CITIES.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => handleCityChange(c.id)}
                    className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                      activeCity === c.id
                        ? 'bg-[#64d2ff] font-semibold text-slate-950 shadow-[0_0_20px_rgba(100,210,255,0.45)]'
                        : 'border border-white/15 bg-white/[0.06] text-white/80 hover:bg-white/15 hover:text-white'
                    }`}
                  >
                    {c.name} · {c.authority}
                  </button>
                ))}
              </div>

              <h1 className="hero-stagger font-display text-5xl font-semibold leading-[1.01] tracking-[-0.045em] text-white sm:text-6xl xl:text-[74px]">
                <span className="block">Every street seen.</span>
                <span className="block text-white/85">
                  Every fix <em className="font-serif-accent">verified.</em>
                </span>
              </h1>

              <p className="hero-stagger max-w-xl text-base leading-relaxed text-white/80 sm:text-lg">
                Snap a pothole, broken streetlight, or water burst. CivicPulse triages urgency
                with vision AI, prevents duplicate spam with 64-dim embeddings, and tracks repair
                proof from field crew to citizen sign-off.
              </p>

              <div className="hero-stagger flex flex-wrap items-center gap-3.5 pt-1">
                <MagneticWrap>
                  <Link href="/report" className="ms-btn-roll">
                    <span className="ms-btn-roll__label">
                      <span className="ms-btn-roll__inner">
                        <span>Report a Problem</span>
                        <span aria-hidden="true">Report a Problem</span>
                      </span>
                    </span>
                    <span className="ms-btn-roll__chip" aria-hidden="true">
                      <ArrowRight className="h-4 w-4" />
                    </span>
                  </Link>
                </MagneticWrap>
                <MagneticWrap>
                  <a href="#live-map" className="ms-btn-ghost">
                    Explore Live Map
                    <ArrowDown className="h-4 w-4 text-[#64d2ff]" />
                  </a>
                </MagneticWrap>
              </div>

              <div className="hero-stagger flex flex-wrap items-center gap-2 pt-1" role="group" aria-label="Switch ambient stage backdrop">
                <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-white/45">
                  Backdrop
                </span>
                {HERO_SCENES.map((scene, sIdx) => (
                  <button
                    key={scene.id}
                    type="button"
                    onClick={() => setHeroSceneIdx(sIdx)}
                    className={`cursor-pointer rounded-full px-2.5 py-1 font-mono text-[11px] transition ${
                      heroSceneIdx === sIdx
                        ? 'bg-white/18 text-white ring-1 ring-white/35'
                        : 'text-white/55 hover:bg-white/10 hover:text-white/85'
                    }`}
                  >
                    {scene.code} · {scene.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Right: 3D Tilted Interactive Liquid Glass Live Incident Switcher */}
            <div
              className="hero-stagger lg:col-span-5"
              onMouseEnter={() => setHeroPaused(true)}
              onMouseLeave={() => setHeroPaused(false)}
            >
              {featured ? (
                <TiltedGlassCard className="p-4 sm:p-5">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 text-xs font-medium text-white/80">
                      <span className="radar-dot h-2 w-2 rounded-full bg-[#ff453a]" />
                      Priority triage feed
                    </span>
                    <div className="flex items-center gap-1.5">
                      {topIncidents.map((inc, idx) => (
                        <button
                          key={inc.id}
                          type="button"
                          onClick={() => {
                            setHeroSlideIdx(idx);
                            setHeroPaused(true);
                          }}
                          aria-label={`Show priority incident ${idx + 1}`}
                          className={`cursor-pointer rounded-full px-2 py-0.5 font-mono text-[10px] transition ${
                            idx === heroSlideIdx % topIncidents.length
                              ? 'bg-[#64d2ff] font-semibold text-slate-950'
                              : 'bg-white/10 text-white/70 hover:bg-white/20'
                          }`}
                        >
                          0{idx + 1}
                        </button>
                      ))}
                      <span className="ml-1 font-mono text-xs text-[#64d2ff]">
                        {featured.ticket_code}
                      </span>
                    </div>
                  </div>

                  {featured.image_url && (
                    <div className="relative h-52 w-full overflow-hidden rounded-[20px] border border-white/18">
                      <img
                        src={mediaUrl(featured.image_url) || ''}
                        alt={featured.title}
                        className="h-full w-full object-cover transition-transform duration-700"
                      />
                      {/* Vision AI Corner Reticle & Live Scan Sweep */}
                      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
                        <div className="scan-sweep-line absolute inset-x-0 h-12 bg-gradient-to-b from-transparent via-[#64d2ff]/25 to-transparent" />
                        <span className="absolute top-3 left-3 h-4 w-4 rounded-tl-md border-t-2 border-l-2 border-[#64d2ff]/70" />
                        <span className="absolute top-3 right-3 h-4 w-4 rounded-tr-md border-t-2 border-r-2 border-[#64d2ff]/70" />
                        <span className="absolute bottom-3 left-3 h-4 w-4 rounded-bl-md border-b-2 border-l-2 border-[#64d2ff]/70" />
                        <span className="absolute right-3 bottom-3 h-4 w-4 rounded-br-md border-r-2 border-b-2 border-[#64d2ff]/70" />
                      </div>
                      <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/80 to-transparent" />
                      <div className="absolute top-4 left-4">
                        <SeverityBadge severity={featured.severity} />
                      </div>
                      <div className="vg-pill absolute top-4 right-4 px-3 py-1 font-mono text-xs font-semibold text-white">
                        AI {featured.urgency_score}/100
                      </div>
                      <div className="absolute right-4 bottom-3 left-4 flex items-center justify-between text-xs text-white/90">
                        <span className="flex items-center gap-1.5 font-medium">
                          <MapPin className="h-3.5 w-3.5 text-[#64d2ff]" />
                          {featured.ward_name}
                        </span>
                        <span className="font-mono text-[11px] text-white/75">
                          {featured.lat.toFixed(4)}, {featured.lng.toFixed(4)}
                        </span>
                      </div>
                    </div>
                  )}

                  <div className="mt-4 space-y-3">
                    <h2 className="line-clamp-1 text-base font-semibold text-white">
                      {featured.title}
                    </h2>
                    <div className="flex items-center justify-between gap-2 border-t border-white/12 pt-3">
                      <StatusBadge status={featured.status} />
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => jumpToMapReport(featured.id)}
                          className="cursor-pointer text-xs font-medium text-white/75 transition hover:text-white"
                        >
                          Locate on map
                        </button>
                        <Link
                          href={`/reports/${featured.id}`}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#64d2ff] hover:text-white"
                        >
                          Inspect live
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    </div>
                  </div>
                </TiltedGlassCard>
              ) : (
                <div className="vg-panel h-[364px] animate-pulse p-5">
                  <div className="mb-3 flex items-center justify-between">
                    <div className="h-3 w-36 rounded-full bg-white/15" />
                    <div className="h-3 w-20 rounded-full bg-white/10" />
                  </div>
                  <div className="h-52 w-full rounded-[20px] bg-white/10" />
                  <div className="mt-4 h-4 w-3/4 rounded-full bg-white/15" />
                  <div className="mt-4 h-6 w-28 rounded-full bg-white/10" />
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Bottom Floating iOS 26 Liquid Glass Telemetry Dock */}
        <div className="hero-stagger relative z-10 mx-auto w-full max-w-[1440px] px-5 pb-20 sm:px-8 md:pb-8">
          <div className="vg-panel grid grid-cols-2 divide-y divide-white/12 md:grid-cols-4 md:divide-x md:divide-y-0">
            <div className="px-6 py-4">
              <p className="text-xs text-white/60">Open civic issues</p>
              <p className="mt-1 font-mono text-3xl font-semibold text-white">
                <AnimatedCounter value={summary?.open_reports} />
              </p>
              <p className="mt-0.5 text-xs text-white/55">
                {summary?.unassigned_queue ?? 0} awaiting field dispatch
              </p>
            </div>
            <div className="px-6 py-4">
              <p className="text-xs text-white/60">Urgent hazards</p>
              <p className="mt-1 font-mono text-3xl font-semibold text-[#ff453a]">
                <AnimatedCounter value={summary?.urgent_open} />
              </p>
              <p className="mt-0.5 text-xs text-white/55">Fast-track SLA under 12 hours</p>
            </div>
            <div className="px-6 py-4">
              <p className="text-xs text-white/60">DBSCAN hotspots</p>
              <p className="mt-1 font-mono text-3xl font-semibold text-[#64d2ff]">
                <AnimatedCounter value={summary?.hotspot_count} />
              </p>
              <p className="mt-0.5 text-xs text-white/55">
                Spatial clusters across {wards.length || 8} wards
              </p>
            </div>
            <div className="px-6 py-4">
              <p className="text-xs text-white/60">Citizen-verified fixes</p>
              <p className="mt-1 font-mono text-3xl font-semibold text-[#30d158]">
                <AnimatedCounter value={summary?.verified_resolved} />
                <span className="ml-2 text-base font-medium text-[#30d158]/80">
                  <AnimatedCounter value={summary?.resolution_rate_pct ?? 0} suffix="%" />
                </span>
              </p>
              <p className="mt-0.5 text-xs text-white/55">
                {summary?.pending_verification ?? 0} pending visual sign-off
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* EDITORIAL MANIFESTO & MUNICIPAL CORRIDOR MARQUEE */}
      <ManifestoReveal />
      <CityCorridorMarquee />

      {/* ACT 2: INTERACTIVE LIQUID GLASS BENTO ARCHITECTURE */}
      <section
        id="how-it-works"
        className="mx-auto max-w-[1440px] scroll-mt-20 space-y-8 px-5 pt-24 pb-20 sm:px-8"
      >
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div className="max-w-2xl">
            <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#64d2ff]">
              [ 02 ] Unified Governance Loop
            </span>
            <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight text-white sm:text-4xl">
              From street photo to <em className="font-serif-accent">verified</em> repair.
            </h2>
            <p className="mt-2 text-base text-white/65">
              One unified loop connecting citizens, AI vision pipelines, municipal officers, and
              field engineers — no fragmented departmental portals.
            </p>
          </div>
          <Link href="/dashboard" className="vg-btn-glass self-start md:self-auto">
            Open Authority Hub
            <ArrowUpRight className="h-4 w-4 text-[#64d2ff]" />
          </Link>
        </div>

        <LiveLoopMotion />

        {/* Asymmetric Apple-Style Liquid Glass Spotlight Bento Grid */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Card 1 (7 cols): AI Vision + 64-Dim Duplicate Embeddings */}
          <SpotlightCard
            className="bento-reveal p-6 sm:p-7 lg:col-span-7"
            spotlightColor="rgba(10, 132, 255, 0.24)"
          >
            <div className="flex h-full flex-col justify-between gap-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <span className="inline-flex items-center gap-1.5 font-mono text-xs text-[#64d2ff]">
                    <Sparkles className="h-3.5 w-3.5" />
                    01 · Vision AI + Embeddings
                  </span>
                  <h3 className="mt-2 font-display text-2xl font-semibold text-white">
                    Instant severity scoring & duplicate prevention
                  </h3>
                  <p className="mt-2 max-w-xl text-sm leading-relaxed text-white/70">
                    Every uploaded photograph is classified across 8 municipal issue categories,
                    scored 0–100 for urgency, and compared against nearby open tickets using 64-dim
                    visual embeddings + Haversine distance.
                  </p>
                </div>
                <Link href="/report" className="vg-btn-primary min-h-9 px-4 text-xs">
                  Try AI Reporter
                </Link>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
                <div className="relative h-44 overflow-hidden rounded-[20px] border border-white/16 sm:col-span-6">
                  <img
                    src={mediaUrl('/uploads/seed/pothole_before.png') || ''}
                    alt="Real Indian pothole classified by CivicPulse AI"
                    className="h-full w-full object-cover"
                  />
                  <div className="vg-pill absolute bottom-2.5 left-2.5 px-2.5 py-1 font-mono text-[11px] text-white">
                    96% Pothole · Critical
                  </div>
                </div>
                <div className="vg-cell flex flex-col justify-between p-4 sm:col-span-6">
                  <div>
                    <p className="text-xs font-medium text-[#ff9f0a]">Duplicate match detected</p>
                    <p className="mt-1 font-mono text-lg font-semibold text-white">
                      95% match · 15.5 m
                    </p>
                    <p className="mt-1 text-xs text-white/65">
                      Citizens confirm & upvote existing nearby tickets instead of flooding crews
                      with duplicates.
                    </p>
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-2.5 font-mono text-[11px] text-white/60">
                    <span>Vector dims: 64</span>
                    <span className="text-[#30d158]">Gemini Vision ready</span>
                  </div>
                </div>
              </div>
            </div>
          </SpotlightCard>

          {/* Card 2 (5 cols): Before & After Visual Proof */}
          <SpotlightCard
            className="bento-reveal p-6 sm:p-7 lg:col-span-5"
            spotlightColor="rgba(48, 209, 88, 0.22)"
          >
            <div className="flex h-full flex-col justify-between gap-5">
              <div>
                <span className="inline-flex items-center gap-1.5 font-mono text-xs text-[#30d158]">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  02 · Resolution Proof
                </span>
                <h3 className="mt-2 font-display text-2xl font-semibold text-white">
                  Before & after citizen sign-off
                </h3>
                <p className="mt-2 text-sm text-white/70">
                  Field engineers upload after-repair photos. Our verifier measures visual ROI
                  delta, flags recycled photos, and invites the citizen to close or reopen.
                </p>
              </div>

              <Link
                href="/reports/rep-1009"
                className="group relative block h-44 overflow-hidden rounded-[20px] border border-white/18"
              >
                <div className="grid h-full w-full grid-cols-2">
                  <img
                    src={mediaUrl('/uploads/seed/pothole_before.png') || ''}
                    alt="Before repair"
                    className="h-full w-full object-cover"
                  />
                  <img
                    src={mediaUrl('/uploads/seed/pothole_after.png') || ''}
                    alt="After repair"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="pointer-events-none absolute inset-y-0 left-1/2 w-0.5 bg-white/90 shadow-[0_0_12px_white]" />
                <span className="vg-pill absolute top-2.5 left-2.5 px-2.5 py-0.5 text-[11px] font-medium text-white">
                  Before
                </span>
                <span className="absolute top-2.5 right-2.5 rounded-full border border-[#30d158]/50 bg-black/65 px-2.5 py-0.5 text-[11px] font-medium text-[#30d158] backdrop-blur-md">
                  After · 89.4/100
                </span>
                <span className="vg-pill absolute right-3 bottom-3 inline-flex items-center gap-1 px-3 py-1 text-xs font-medium text-white transition group-hover:bg-white/20">
                  Inspect slider
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </span>
              </Link>
            </div>
          </SpotlightCard>

          {/* Bottom 3 Bento Tiles (4 cols each) */}
          <SpotlightCard
            className="bento-reveal p-6 lg:col-span-4"
            spotlightColor="rgba(255, 69, 58, 0.2)"
          >
            <div className="flex h-full flex-col justify-between gap-4">
              <div>
                <Radar className="h-5 w-5 text-[#ff453a]" />
                <h3 className="mt-3 font-display text-lg font-semibold text-white">
                  DBSCAN hotspot GIS
                </h3>
                <p className="mt-1.5 text-sm text-white/65">
                  Automatically clusters high-density open issues within 750 m across Indiranagar,
                  Koramangala, Whitefield, and HSR Layout.
                </p>
              </div>
              <a
                href="#live-map"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#64d2ff] hover:text-white"
              >
                View {summary?.hotspot_count ?? 4} live clusters
                <ChevronRight className="h-3.5 w-3.5" />
              </a>
            </div>
          </SpotlightCard>

          <SpotlightCard
            className="bento-reveal p-6 lg:col-span-4"
            spotlightColor="rgba(100, 210, 255, 0.2)"
          >
            <div className="flex h-full flex-col justify-between gap-4">
              <div>
                <Building2 className="h-5 w-5 text-[#64d2ff]" />
                <h3 className="mt-3 font-display text-lg font-semibold text-white">
                  Authority SLA dispatch
                </h3>
                <p className="mt-1.5 text-sm text-white/65">
                  Officials triage ward backlogs, assign field engineers with 1 click, and monitor
                  real-time SLA deadlines across 8 wards.
                </p>
              </div>
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#64d2ff] hover:text-white"
              >
                Open Authority Hub
                <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </SpotlightCard>

          <SpotlightCard
            className="bento-reveal p-6 lg:col-span-4"
            spotlightColor="rgba(255, 159, 10, 0.2)"
          >
            <div className="flex h-full flex-col justify-between gap-4">
              <div>
                <HardHat className="h-5 w-5 text-[#ff9f0a]" />
                <h3 className="mt-3 font-display text-lg font-semibold text-white">
                  Field engineering ops
                </h3>
                <p className="mt-1.5 text-sm text-white/65">
                  Mobile-ready task list with exact GPS directions, on-site progress toggles, and
                  automated after-photo AI verification.
                </p>
              </div>
              <Link
                href="/field"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#64d2ff] hover:text-white"
              >
                Open Field Ops
                <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </SpotlightCard>
        </div>

        <div className="bento-reveal mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="vg-panel px-5 py-4">
            <p className="text-[11px] uppercase tracking-wider text-white/55">Active city tenants</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-white">
              {analytics?.cities_active ?? 3} Cities
            </p>
            <p className="text-xs text-white/55">Bengaluru · Pune · Indore</p>
          </div>
          <div className="vg-panel px-5 py-4">
            <p className="text-[11px] uppercase tracking-wider text-white/55">Duplicate trucks avoided</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-[#64d2ff]">
              ₹{(analytics?.roi?.truck_rolls_saved_inr ?? 0).toLocaleString('en-IN')}
            </p>
            <p className="text-xs text-white/55">
              {analytics?.roi?.duplicates_prevented ?? 0} dispatches consolidated
            </p>
          </div>
          <div className="vg-panel px-5 py-4">
            <p className="text-[11px] uppercase tracking-wider text-white/55">Contractor escrow holds</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-[#ff453a]">
              ₹{(analytics?.roi?.frozen_payouts_inr ?? 0).toLocaleString('en-IN')}
            </p>
            <p className="text-xs text-white/55">
              {analytics?.roi?.warranty_breaches ?? 0} repeat-defect warranty alerts
            </p>
          </div>
          <div className="vg-panel px-5 py-4">
            <p className="text-[11px] uppercase tracking-wider text-white/55">Intake channels</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-[#30d158]">
              Web + WhatsApp
            </p>
            <p className="text-xs text-white/55">Offline PWA &amp; Cloud API webhook</p>
          </div>
        </div>
      </section>

      {/* ACT 3: FULL-BLEED INTERACTIVE APPLE MAPS LIVE GIS STAGE */}
      <section
        id="live-map"
        className="relative h-[min(92dvh,880px)] min-h-[700px] w-full scroll-mt-0 overflow-hidden border-y border-white/14"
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

        {/* Top-Right GIS Telemetry HUD Strip */}
        <div className="ms-liquid-glass pointer-events-auto absolute top-20 right-16 z-20 hidden w-fit items-center gap-4 rounded-full px-4 py-2 text-xs lg:flex">
          <span className="inline-flex items-center gap-2 font-mono text-[11px] text-white/85">
            <span className="radar-dot h-2 w-2 rounded-full bg-[#30d158]" />
            {cityConfig.authority} LIVE GIS
          </span>
          <span className="h-3.5 w-px bg-white/15" />
          <span className="font-mono text-[11px] text-[#64d2ff]">
            {hotspots.length} DBSCAN clusters
          </span>
          <span className="h-3.5 w-px bg-white/15" />
          <span className="font-mono text-[11px] text-white/75">
            Avg urgency {summary?.avg_urgency ?? 0}/100
          </span>
        </div>

        {/* Floating Apple Maps iOS 26 Liquid Glass Sheet */}
        <aside className="vg-panel pointer-events-auto absolute top-20 bottom-6 left-4 z-20 hidden w-[392px] flex-col overflow-hidden md:flex lg:left-6">
          <div className="flex justify-center pt-2.5 pb-1" aria-hidden="true">
            <span className="h-1 w-9 rounded-full bg-white/30" />
          </div>

          <div className="flex items-center justify-between gap-3 border-b border-white/12 px-5 pt-2 pb-3.5">
            <div>
              <h2 className="font-display text-[20px] font-semibold text-white">Live Map</h2>
              <p className="text-xs text-white/60">
                {cityConfig.name} ({cityConfig.authority}) · {reports.length} plotted pins
              </p>
            </div>
            <Link href="/report" className="vg-btn-primary min-h-9 px-4 text-xs">
              <Plus className="h-3.5 w-3.5" />
              Report
            </Link>
          </div>

          <div className="space-y-2.5 border-b border-white/12 px-4 py-3">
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

          <div className="vg-scroll flex-1 overflow-y-auto divide-y divide-white/10">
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
                        active ? 'bg-white/14' : 'hover:bg-white/8'
                      }`}
                    >
                      {thumb && (
                        <img
                          src={thumb}
                          alt={r.title}
                          className="h-14 w-16 shrink-0 rounded-2xl border border-white/18 object-cover shadow-sm"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] text-[#64d2ff]">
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
                            className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-white/16 bg-white/10 px-2 py-0.5 font-mono text-[10px] text-white/90 transition hover:bg-white/20"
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
                  className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3.5 text-left transition hover:bg-white/10"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-white">{hs.ward_name}</span>
                      <span
                        className={`font-mono text-xs ${
                          hs.risk_level === 'critical' ? 'text-[#ff453a]' : 'text-[#ff9f0a]'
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

        {/* Bottom-Right Floating iOS Map Layer & Legend Liquid Glass Dock */}
        <div className="pointer-events-auto absolute right-4 bottom-6 z-20 flex flex-wrap items-center justify-end gap-2 lg:right-6">
          <div className="vg-pill hidden items-center gap-3.5 px-4 py-2 text-[11px] font-medium text-white/85 sm:flex">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#ff453a]" /> Critical
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#ff9f0a]" /> High
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#0a84ff]" /> Medium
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

      {/* ACT 4: TRACKED COMMUNITY REPORTS SPOTLIGHT GRID */}
      <section
        id="reports-feed"
        className="mx-auto max-w-[1440px] scroll-mt-20 space-y-6 px-5 pt-20 pb-24 sm:px-8 md:pb-16"
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#64d2ff]">
              [ 03 ] Verified Field Ledger
            </span>
            <h2 className="mt-2 font-display text-3xl font-semibold text-white">
              Tracked <em className="font-serif-accent">incidents</em> &amp; proof
            </h2>
            <p className="mt-1 text-sm text-white/60">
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
              <SpotlightCard key={r.id} className="group">
                <Link href={`/reports/${r.id}`} className="flex h-full flex-col">
                  <div className="relative h-48 w-full overflow-hidden">
                    {imgSrc && (
                      <img
                        src={imgSrc}
                        alt={r.title}
                        className="h-full w-full object-cover transition duration-700 ease-out group-hover:scale-[1.06]"
                      />
                    )}
                    <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/85 to-transparent" />
                    <div className="absolute top-3 left-3 flex items-center gap-1.5">
                      <SeverityBadge severity={r.severity} />
                      {r.warranty_breach && (
                        <span className="rounded-full border border-rose-400/45 bg-rose-500/80 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur-md">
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
                      <span className="font-mono text-[#64d2ff]">{r.ticket_code}</span>
                      <span className="text-white/55">{r.ward_name}</span>
                    </div>
                    <h3 className="mt-2 line-clamp-2 text-base font-semibold text-white group-hover:text-[#64d2ff]">
                      {r.title}
                    </h3>
                    <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-white/65">
                      {r.description}
                    </p>
                    <div className="mt-auto flex items-center justify-between gap-2 border-t border-white/12 pt-3.5 mt-4">
                      <StatusBadge status={r.status} />
                      <span className="font-mono text-xs text-white/60">{r.upvotes} votes</span>
                    </div>
                  </div>
                </Link>
              </SpotlightCard>
            );
          })}
        </div>
      </section>

      {/* ACT 5: CLOSING ARCHITECTURE & PARTICLE WAVE STAGE */}
      <ClosingStageBanner />
    </div>
  );
}
