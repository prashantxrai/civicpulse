'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Award,
  Bell,
  Building2,
  Camera,
  CheckCheck,
  ChevronDown,
  Cpu,
  Globe2,
  HardHat,
  LogIn,
  LogOut,
  Map as MapIcon,
  ShieldCheck,
  User as UserIcon,
  X,
} from 'lucide-react';
import { apiFetch, formatRelativeTime } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { LOCALE_OPTIONS, useI18n, type LocaleCode } from '@/lib/i18n';

const PRIMARY_NAV_ITEMS = [
  { href: '/', key: 'nav.maps', label: 'Maps', icon: MapIcon },
  { href: '/report', key: 'nav.report', label: 'Report', icon: Camera },
  { href: '/scorecard', key: 'nav.scorecard', label: 'Scorecard', icon: Award },
];

const OPERATIONS_NAV_ITEMS = [
  { href: '/dashboard', key: 'nav.authority', label: 'Authority', icon: Building2 },
  { href: '/field', key: 'nav.field', label: 'Field', icon: HardHat },
  { href: '/contractors', key: 'nav.contractors', label: 'Contractors', icon: ShieldCheck },
  { href: '/onboarding', key: 'nav.saas', label: 'City SaaS', icon: Globe2 },
  { href: '/telemetry', key: 'nav.telemetry', label: 'System Telemetry', icon: Cpu },
];

const MOBILE_NAV_ITEMS = [
  { href: '/', key: 'nav.maps', label: 'Maps', icon: MapIcon },
  { href: '/report', key: 'nav.report', label: 'Report', icon: Camera },
  { href: '/scorecard', key: 'nav.scorecard', label: 'Scorecard', icon: Award },
  { href: '/dashboard', key: 'nav.authority', label: 'Authority', icon: Building2 },
  { href: '/field', key: 'nav.field', label: 'Field', icon: HardHat },
];

export function Navbar() {
  const pathname = usePathname();
  const { user, notifications, unreadCount, toast, logout, markAllRead, dismissToast } =
    useAuth();
  const { locale, setLocale, t } = useI18n();
  const [notifOpen, setNotifOpen] = useState(false);
  const [opsOpen, setOpsOpen] = useState(false);
  const opsMenuRef = useRef<HTMLDivElement | null>(null);
  const [pushStatus, setPushStatus] = useState<'idle' | 'enabled' | 'unsupported'>('idle');

  const isEmbedRoute = pathname?.startsWith('/embed');
  const isOpsRouteActive = OPERATIONS_NAV_ITEMS.some((item) => pathname === item.href);

  useEffect(() => {
    setOpsOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!opsOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (opsMenuRef.current && !opsMenuRef.current.contains(e.target as Node)) {
        setOpsOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpsOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [opsOpen]);

  if (isEmbedRoute) {
    return null;
  }

  const handleEnablePush = async () => {
    try {
      if (!('Notification' in window) || !('serviceWorker' in navigator)) {
        setPushStatus('unsupported');
        return;
      }
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') return;
      const reg = await navigator.serviceWorker.ready;
      const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
      if (!vapidKey) return;
      const pad = '='.repeat((4 - (vapidKey.length % 4)) % 4);
      const raw = atob((vapidKey + pad).replace(/-/g, '+').replace(/_/g, '/'));
      const applicationServerKey = new Uint8Array([...raw].map((c) => c.charCodeAt(0)));
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey,
      });
      await apiFetch('/api/notifications/subscribe', {
        method: 'POST',
        body: JSON.stringify({ subscription: sub.toJSON() }),
      });
      setPushStatus('enabled');
    } catch {
      setPushStatus('unsupported');
    }
  };

  return (
    <>
      {/* Concept 04 Brushed Alloy + Concept 06 Translucent Spatial Glass Header */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-50 border-b border-slate-900/10 bg-[#f4f7f6]/88 px-3.5 py-2.5 backdrop-blur-xl sm:px-5 lg:px-8">
        <div className="pointer-events-auto mx-auto flex max-w-[1440px] items-center justify-between gap-2.5 lg:gap-4">
          {/* Left: Precision Hardware Console Identity + Segmented Mode Keys */}
          <div className="flex items-center gap-3 md:gap-4 lg:gap-8">
            <Link
              href="/"
              className="group flex shrink-0 items-center gap-2 sm:gap-2.5"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-900/15 bg-[#0b2b26] shadow-[0_2px_0_rgba(15,23,42,0.18)]">
                <span className="h-2.5 w-2.5 rounded-full bg-[#ff4f00] shadow-[0_0_8px_#ff4f00]" />
              </span>
              <span className="flex flex-col font-display text-[15px] font-bold uppercase leading-[0.9] tracking-[-0.02em] text-slate-900 sm:text-[17px]">
                <span>CIVIC</span>
                <span className="text-[#0b2b26]">PULSE</span>
              </span>
            </Link>

            <nav
              aria-label="Primary navigation"
              className="ios-seg-track hidden items-center gap-0.5 md:flex lg:gap-1"
            >
              {PRIMARY_NAV_ITEMS.map((item) => {
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`rounded-full px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap transition lg:px-3.5 lg:text-[13px] ${
                      active
                        ? 'ios-seg-active'
                        : 'text-slate-600 hover:text-slate-950'
                    }`}
                  >
                    {t(item.key, item.label)}
                  </Link>
                );
              })}

              {/* Consolidated Operations Hardware Keycap Dropdown */}
              <div ref={opsMenuRef} className="relative">
                <button
                  type="button"
                  aria-expanded={opsOpen}
                  aria-haspopup="menu"
                  onClick={() => setOpsOpen((v) => !v)}
                  className={`inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap transition lg:px-3.5 lg:text-[13px] ${
                    isOpsRouteActive || opsOpen
                      ? 'ios-seg-active'
                      : 'text-slate-600 hover:text-slate-950'
                  }`}
                >
                  <span>Operations</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform ${opsOpen ? 'rotate-180' : ''}`}
                  />
                </button>

                {opsOpen && (
                  <div
                    role="menu"
                    className="vg-panel-strong absolute left-0 mt-3 w-56 overflow-hidden py-1.5"
                  >
                    {OPERATIONS_NAV_ITEMS.map((item) => {
                      const Icon = item.icon;
                      const active = pathname === item.href;
                      return (
                        <Link
                          key={item.href}
                          role="menuitem"
                          href={item.href}
                          onClick={() => setOpsOpen(false)}
                          className={`flex items-center gap-2.5 px-4 py-2.5 text-xs font-semibold transition ${
                            active
                              ? 'bg-[#0b2b26] text-white'
                              : 'text-slate-700 hover:bg-slate-100 hover:text-slate-950'
                          }`}
                        >
                          <Icon
                            className={`h-3.5 w-3.5 shrink-0 ${
                              active ? 'text-[#22d3ee]' : 'text-slate-500'
                            }`}
                          />
                          <span>{t(item.key, item.label)}</span>
                        </Link>
                      );
                    })}
                    <div className="mt-1 border-t border-slate-900/10 px-3 pt-2 pb-1 lg:hidden">
                      <select
                        aria-label="Tablet Interface Language"
                        value={locale}
                        onChange={(e) => setLocale(e.target.value as LocaleCode)}
                        className="vg-select min-h-8 py-1 font-mono text-[11px]"
                      >
                        {LOCALE_OPTIONS.map((opt) => (
                          <option key={opt.code} value={opt.code}>
                            {opt.label} · {opt.native}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}
              </div>
            </nav>
          </div>

          {/* Right: Language Key + Notifications + Account + Safety-Orange CTA Keycap */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            <select
              aria-label="Interface Language"
              value={locale}
              onChange={(e) => setLocale(e.target.value as LocaleCode)}
              className="hidden h-8 cursor-pointer rounded-full border border-slate-900/14 bg-white px-2.5 font-mono text-[11px] font-semibold text-slate-800 shadow-[0_1px_0_rgba(15,23,42,0.08)] outline-none lg:inline-flex"
            >
              {LOCALE_OPTIONS.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.label} · {opt.native}
                </option>
              ))}
            </select>

            {/* Alerts Button */}
            <div className="relative">
              <button
                type="button"
                aria-label={`Notifications (${unreadCount} unread)`}
                onClick={() => setNotifOpen((v) => !v)}
                className="relative flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-slate-900/12 bg-white text-slate-700 shadow-[0_2px_0_rgba(15,23,42,0.07)] transition hover:border-slate-900/25 hover:text-slate-950"
              >
                <Bell className="h-[16px] w-[16px]" aria-hidden="true" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#ff4f00] px-1 font-mono text-[10px] font-bold text-white shadow-sm">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="vg-panel-strong absolute right-0 mt-3 w-80 overflow-hidden sm:w-96">
                  <div className="flex items-center justify-between border-b border-slate-900/10 px-5 py-3.5">
                    <span className="text-sm font-bold text-slate-900">
                      Notifications ({unreadCount})
                    </span>
                    <div className="flex items-center gap-3">
                      {pushStatus === 'idle' && (
                        <button
                          type="button"
                          onClick={handleEnablePush}
                          className="cursor-pointer rounded-full border border-blue-600/30 bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 hover:bg-blue-100"
                        >
                          Enable Push
                        </button>
                      )}
                      {pushStatus === 'enabled' && (
                        <span className="text-[11px] font-semibold text-emerald-700">Push live</span>
                      )}
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={markAllRead}
                          className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-[#0b2b26] hover:text-[#ff4f00]"
                        >
                          <CheckCheck className="h-3.5 w-3.5" />
                          Read all
                        </button>
                      )}
                      <button
                        type="button"
                        aria-label="Close notifications"
                        onClick={() => setNotifOpen(false)}
                        className="cursor-pointer rounded-full bg-slate-100 p-1 text-slate-700 hover:bg-slate-200"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="vg-scroll max-h-80 divide-y divide-slate-900/8 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <p className="p-6 text-center text-xs text-slate-500">No notifications.</p>
                    ) : (
                      notifications.map((n) => (
                        <Link
                          key={n.id}
                          href={n.report_id ? `/reports/${n.report_id}` : '/'}
                          onClick={() => setNotifOpen(false)}
                          className={`block px-5 py-3.5 transition hover:bg-slate-50 ${
                            n.is_read ? 'opacity-65' : 'bg-cyan-50/70'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-xs font-bold text-slate-900">{n.title}</p>
                            <span className="shrink-0 font-mono text-[10px] text-slate-500">
                              {formatRelativeTime(n.created_at)}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-slate-600 line-clamp-2">{n.body}</p>
                        </Link>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Account Link + Sign Out */}
            <div className="flex items-center gap-1.5">
              <Link
                href={user ? '/profile' : '/login'}
                className="vg-btn-glass h-9 min-h-9 px-3 text-xs font-semibold"
              >
                {user ? (
                  <>
                    {user.role === 'authority' ? (
                      <ShieldCheck className="h-3.5 w-3.5 text-[#0b2b26]" />
                    ) : user.role === 'field_worker' ? (
                      <HardHat className="h-3.5 w-3.5 text-[#ff4f00]" />
                    ) : (
                      <UserIcon className="h-3.5 w-3.5 text-emerald-600" />
                    )}
                    <span className="hidden max-w-36 truncate sm:inline">{user.name}</span>
                  </>
                ) : (
                  <>
                    <LogIn className="h-3.5 w-3.5 text-[#ff4f00]" />
                    <span>{t('nav.signIn', 'Sign in')}</span>
                  </>
                )}
              </Link>
              {user && (
                <button
                  type="button"
                  onClick={() => void logout()}
                  title="Sign out"
                  aria-label="Sign out"
                  className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-slate-900/14 bg-white text-slate-600 shadow-[0_2px_0_rgba(15,23,42,0.07)] transition hover:border-rose-500/40 hover:text-rose-600"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <Link
              href="/report"
              className="vg-btn-primary hidden h-9 min-h-9 px-3.5 text-xs sm:inline-flex lg:px-4"
            >
              {t('nav.startReport', 'Start Report')}
            </Link>
          </div>
        </div>
      </header>

      {/* Notification Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="vg-panel-strong fixed right-4 bottom-24 z-50 w-80 p-4 md:bottom-6"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-[#0b2b26]">{toast.title}</p>
              <p className="mt-1 text-xs text-slate-600">{toast.body}</p>
            </div>
            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={dismissToast}
              className="cursor-pointer rounded-full bg-slate-100 p-1 text-slate-600 hover:bg-slate-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Concept 04 + 06: Brushed Aluminum Spatial Bottom Dock (Mobile) */}
      <nav
        aria-label="Mobile navigation"
        className="vg-pill fixed inset-x-3 bottom-3 z-50 grid grid-cols-5 p-1.5 md:hidden"
      >
        {MOBILE_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-full text-[11px] font-semibold transition ${
                active ? 'bg-[#0b2b26] text-white shadow-sm' : 'text-slate-600'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {item.label}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
