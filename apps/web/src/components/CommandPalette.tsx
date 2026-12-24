'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Award,
  Building2,
  Camera,
  Globe2,
  HardHat,
  Map as MapIcon,
  MessageSquare,
  Search,
  ShieldCheck,
  Terminal,
  User as UserIcon,
  X,
} from 'lucide-react';
import { apiFetch, type CivicReport, type UserRole } from '@/lib/api';
import { useAuth } from '@/lib/auth';

interface PaletteItem {
  id: string;
  group: string;
  label: string;
  subtitle: string;
  icon: React.ReactNode;
  action: () => void;
}

export function CommandPalette() {
  const router = useRouter();
  const { loginDemo } = useAuth();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [reports, setReports] = useState<CivicReport[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIndex(0);
    setTimeout(() => inputRef.current?.focus(), 20);
    apiFetch<{ reports: CivicReport[] }>('/api/reports?city=all')
      .then((res) => setReports(res.reports.slice(0, 30)))
      .catch(() => undefined);
  }, [open]);

  const go = (href: string) => {
    setOpen(false);
    router.push(href);
  };

  const switchRole = async (role: UserRole) => {
    setOpen(false);
    await loginDemo(role).catch(() => undefined);
  };

  const allItems = useMemo<PaletteItem[]>(() => {
    const nav: PaletteItem[] = [
      {
        id: 'nav-home',
        group: 'Navigate',
        label: 'Live Multi-City GIS Map',
        subtitle: 'Bengaluru · Pune · Indore hotspots & corridor flythrough',
        icon: <MapIcon className="h-4 w-4 text-[#e8b48a]" />,
        action: () => go('/#live-map'),
      },
      {
        id: 'nav-report',
        group: 'Navigate',
        label: 'Citizen AI Reporter',
        subtitle: 'Upload street photo for Gemini Vision triage & dedupe',
        icon: <Camera className="h-4 w-4 text-sky-400" />,
        action: () => go('/report'),
      },
      {
        id: 'nav-wa',
        group: 'Navigate',
        label: 'WhatsApp Intake Simulator',
        subtitle: 'Auto-open zero-install Cloud API webhook bot',
        icon: <MessageSquare className="h-4 w-4 text-emerald-400" />,
        action: () => go('/report?wa=1'),
      },
      {
        id: 'nav-dashboard',
        group: 'Navigate',
        label: 'Authority Dispatch & Escrow Ledger',
        subtitle: 'Assign crews, issue Escrow Freeze Notices & export CSV',
        icon: <Building2 className="h-4 w-4 text-amber-400" />,
        action: () => go('/dashboard'),
      },
      {
        id: 'nav-field',
        group: 'Navigate',
        label: 'Field Engineer Ops Queue',
        subtitle: 'Multi-city work orders & after-photo AI verification',
        icon: <HardHat className="h-4 w-4 text-orange-400" />,
        action: () => go('/field'),
      },
      {
        id: 'nav-scorecard',
        group: 'Navigate',
        label: 'Public Ward Scorecard & ROI Simulator',
        subtitle: 'Transparency leaderboard & B2G municipal savings calculator',
        icon: <Award className="h-4 w-4 text-[#e8b48a]" />,
        action: () => go('/scorecard'),
      },
      {
        id: 'nav-contractors',
        group: 'Navigate',
        label: 'Empaneled Contractor Portal & Escrow Disputes',
        subtitle: '180-day warranty countdowns, reliability scores & dispute docket',
        icon: <ShieldCheck className="h-4 w-4 text-rose-400" />,
        action: () => go('/contractors'),
      },
      {
        id: 'nav-onboarding',
        group: 'Navigate',
        label: 'City GeoJSON Onboarding & SaaS Billing Studio',
        subtitle: 'Upload ward polygons, meter usage & generate GST tax invoices',
        icon: <Globe2 className="h-4 w-4 text-sky-400" />,
        action: () => go('/onboarding'),
      },
      {
        id: 'nav-workbench',
        group: 'Navigate',
        label: 'Live Full-Stack Backend Console',
        subtitle: 'Run live HTTP probes & inspect audit ledger',
        icon: <Terminal className="h-4 w-4 text-emerald-400" />,
        action: () => go('/#live-workbench'),
      },
    ];

    const roles: PaletteItem[] = [
      {
        id: 'role-citizen',
        group: 'Switch Persona',
        label: 'Switch to Citizen (Aarav Sharma)',
        subtitle: 'Report issues, upvote duplicates & verify repairs',
        icon: <UserIcon className="h-4 w-4 text-emerald-400" />,
        action: () => void switchRole('citizen'),
      },
      {
        id: 'role-authority',
        group: 'Switch Persona',
        label: 'Switch to Authority (Rajesh Kulkarni, IAS)',
        subtitle: 'Dispatch field crews & enforce contractor escrow holds',
        icon: <ShieldCheck className="h-4 w-4 text-sky-400" />,
        action: () => void switchRole('authority'),
      },
      {
        id: 'role-field',
        group: 'Switch Persona',
        label: 'Switch to Field Engineer (Vikram Nair)',
        subtitle: 'Start assigned jobs & upload before/after proof',
        icon: <HardHat className="h-4 w-4 text-amber-400" />,
        action: () => void switchRole('field_worker'),
      },
    ];

    const tickets: PaletteItem[] = reports.map((r) => ({
      id: `rep-${r.id}`,
      group: 'Live Tickets',
      label: `${r.ticket_code} · ${r.title}`,
      subtitle: `${r.ward_name}, ${r.city || 'Bengaluru'} · Urgency ${r.urgency_score}/100`,
      icon: <ArrowRight className="h-3.5 w-3.5 text-[#e8b48a]" />,
      action: () => go(`/reports/${r.id}`),
    }));

    return [...nav, ...roles, ...tickets];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reports]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allItems.slice(0, 14);
    return allItems
      .filter(
        (item) =>
          item.label.toLowerCase().includes(q) ||
          item.subtitle.toLowerCase().includes(q) ||
          item.group.toLowerCase().includes(q)
      )
      .slice(0, 14);
  }, [allItems, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => Math.min(filtered.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && filtered[activeIndex]) {
      e.preventDefault();
      filtered[activeIndex].action();
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center bg-black/70 px-4 pt-[12vh] backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="CivicPulse Quick Command Palette"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-3xl border border-[#e8b48a]/30 bg-[#1a0e06]/95 shadow-[0_28px_80px_rgba(0,0,0,0.75)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-[#e8b48a]/16 px-5 py-4">
          <Search className="h-4 w-4 shrink-0 text-[#e8b48a]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleInputKeyDown}
            placeholder="Search tickets, wards, pages, or switch roles…"
            className="w-full bg-transparent text-sm text-white placeholder-white/45 outline-none"
          />
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close command palette"
            className="cursor-pointer rounded-full bg-white/10 p-1 text-white/75 hover:bg-white/20"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="vg-scroll max-h-80 overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <p className="p-6 text-center text-xs text-white/55">
              No matching pages, personas, or tickets.
            </p>
          ) : (
            filtered.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={item.action}
                className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5 text-left transition ${
                  idx === activeIndex ? 'bg-[#e8b48a]/18' : 'hover:bg-white/[0.06]'
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04]">
                    {item.icon}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-white">{item.label}</p>
                    <p className="truncate text-[11px] text-white/55">{item.subtitle}</p>
                  </div>
                </div>
                <span className="shrink-0 rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 font-mono text-[10px] text-white/55">
                  {item.group}
                </span>
              </button>
            ))
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[#e8b48a]/14 px-5 py-2.5 font-mono text-[10px] text-white/45">
          <span>↑↓ Navigate · Enter Open · Esc Close</span>
          <span className="text-[#e8b48a]">CivicPulse Quick Jump</span>
        </div>
      </div>
    </div>
  );
}
