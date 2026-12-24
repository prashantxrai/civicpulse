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
  LogIn,
  Map as MapIcon,
  MessageSquare,
  Search,
  ShieldCheck,
  Terminal,
  X,
} from 'lucide-react';
import { apiFetch, type CivicReport } from '@/lib/api';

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

  const allItems = useMemo<PaletteItem[]>(() => {
    const nav: PaletteItem[] = [
      {
        id: 'nav-home',
        group: 'Navigate',
        label: 'Live Multi-City GIS Map',
        subtitle: 'Bengaluru · Pune · Indore hotspots & 3D urban digital twin',
        icon: <MapIcon className="h-4 w-4 text-[#ff4f00]" />,
        action: () => go('/#live-map'),
      },
      {
        id: 'nav-report',
        group: 'Navigate',
        label: 'Citizen AI Reporter',
        subtitle: 'Upload street photo for Gemini Vision triage & dedupe',
        icon: <Camera className="h-4 w-4 text-sky-600" />,
        action: () => go('/report'),
      },
      {
        id: 'nav-wa',
        group: 'Navigate',
        label: 'Webhook & WhatsApp Sandbox',
        subtitle: 'Test Satellite CV, IoT drains, 2G SMS & Meta WhatsApp intake on /telemetry',
        icon: <MessageSquare className="h-4 w-4 text-emerald-600" />,
        action: () => go('/telemetry'),
      },
      {
        id: 'nav-dashboard',
        group: 'Navigate',
        label: 'Authority Dispatch & Escrow Ledger',
        subtitle: 'Assign crews, issue Escrow Freeze Notices & export CSV',
        icon: <Building2 className="h-4 w-4 text-amber-600" />,
        action: () => go('/dashboard'),
      },
      {
        id: 'nav-field',
        group: 'Navigate',
        label: 'Field Engineer Ops Queue',
        subtitle: 'Multi-city work orders & after-photo AI verification',
        icon: <HardHat className="h-4 w-4 text-orange-600" />,
        action: () => go('/field'),
      },
      {
        id: 'nav-scorecard',
        group: 'Navigate',
        label: 'Public Ward Scorecard',
        subtitle: 'Multi-city ward transparency leaderboard & civic index',
        icon: <Award className="h-4 w-4 text-[#0b2b26]" />,
        action: () => go('/scorecard'),
      },
      {
        id: 'nav-contractors',
        group: 'Navigate',
        label: 'Empaneled Contractor Portal & Escrow Disputes',
        subtitle: '180-day warranty countdowns, reliability scores & dispute docket',
        icon: <ShieldCheck className="h-4 w-4 text-rose-600" />,
        action: () => go('/contractors'),
      },
      {
        id: 'nav-onboarding',
        group: 'Navigate',
        label: 'City GeoJSON Onboarding, SaaS Billing & ROI',
        subtitle: 'Upload ward polygons, generate GST invoices & simulate municipal ROI',
        icon: <Globe2 className="h-4 w-4 text-blue-600" />,
        action: () => go('/onboarding'),
      },
      {
        id: 'nav-workbench',
        group: 'Navigate',
        label: 'System Telemetry & Webhook Sandbox',
        subtitle: 'Run live HTTP probes across Postgres, AI & external sensor webhooks',
        icon: <Terminal className="h-4 w-4 text-emerald-600" />,
        action: () => go('/telemetry'),
      },
      {
        id: 'nav-login',
        group: 'Navigate',
        label: 'Municipal Sign-In & Registration',
        subtitle: 'Authenticate or register a permanent PostgreSQL citizen account',
        icon: <LogIn className="h-4 w-4 text-[#ff4f00]" />,
        action: () => go('/login'),
      },
      {
        id: 'nav-profile',
        group: 'Navigate',
        label: 'Profile, Password & 2FA Settings',
        subtitle: 'Manage TOTP authenticator 2FA, password rotation & ticket history',
        icon: <ShieldCheck className="h-4 w-4 text-emerald-600" />,
        action: () => go('/profile'),
      },
    ];

    const tickets: PaletteItem[] = reports.map((r) => ({
      id: `rep-${r.id}`,
      group: 'Live Tickets',
      label: `${r.ticket_code} · ${r.title}`,
      subtitle: `${r.ward_name}, ${r.city || 'Bengaluru'} · Urgency ${r.urgency_score}/100`,
      icon: <ArrowRight className="h-3.5 w-3.5 text-[#ff4f00]" />,
      action: () => go(`/reports/${r.id}`),
    }));

    return [...nav, ...tickets];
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
        className="vg-panel-strong w-full max-w-xl overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-slate-900/10 px-5 py-4">
          <Search className="h-4 w-4 shrink-0 text-[#ff4f00]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleInputKeyDown}
            placeholder="Search tickets, wards, pages, or switch roles…"
            className="w-full bg-transparent text-sm text-slate-900 placeholder-slate-400 outline-none"
          />
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close command palette"
            className="cursor-pointer rounded-full bg-slate-100 p-1 text-slate-600 hover:bg-slate-200"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="vg-scroll max-h-80 overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <p className="p-6 text-center text-xs text-slate-500">
              No matching pages, personas, or tickets.
            </p>
          ) : (
            filtered.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={item.action}
                className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-left transition ${
                  idx === activeIndex ? 'bg-[#0b2b26] text-white' : 'text-slate-900 hover:bg-slate-100'
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                      idx === activeIndex
                        ? 'border-white/20 bg-white/10'
                        : 'border-slate-900/10 bg-slate-50'
                    }`}
                  >
                    {item.icon}
                  </span>
                  <div className="min-w-0">
                    <p
                      className={`truncate text-xs font-semibold ${
                        idx === activeIndex ? 'text-white' : 'text-slate-900'
                      }`}
                    >
                      {item.label}
                    </p>
                    <p
                      className={`truncate text-[11px] ${
                        idx === activeIndex ? 'text-emerald-100/75' : 'text-slate-500'
                      }`}
                    >
                      {item.subtitle}
                    </p>
                  </div>
                </div>
                <span
                  className={`shrink-0 rounded-full border px-2 py-0.5 font-mono text-[10px] ${
                    idx === activeIndex
                      ? 'border-white/20 bg-white/10 text-emerald-100'
                      : 'border-slate-900/10 bg-slate-100 text-slate-600'
                  }`}
                >
                  {item.group}
                </span>
              </button>
            ))
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-900/10 bg-slate-50 px-5 py-2.5 font-mono text-[10px] text-slate-500">
          <span>↑↓ Navigate · Enter Open · Esc Close</span>
          <span className="font-semibold text-[#0b2b26]">CivicPulse Quick Jump</span>
        </div>
      </div>
    </div>
  );
}
