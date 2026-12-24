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
      {/* Top Espresso-Copper Navigation Header */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-50 border-b border-[#e8b48a]/12 bg-gradient-to-b from-[#150b04]/88 via-[#150b04]/55 to-transparent px-4 py-3 backdrop-blur-md sm:px-8">
        <div className="pointer-events-auto mx-auto flex max-w-[1440px] items-center justify-between gap-4">
          {/* Left: Stacked Two-Line Wordmark + Clean Nav Links */}
          <div className="flex items-center gap-8 lg:gap-12">
            <Link
              href="/"
              className="group flex shrink-0 flex-col font-display text-lg font-extrabold uppercase leading-[0.88] tracking-[-0.01em] transition hover:opacity-90 sm:text-[21px]"
            >
              <span className="text-white">CIVIC</span>
              <span className="text-[#e8b48a]">PULSE</span>
            </Link>

            <nav aria-label="Primary navigation" className="hidden items-center gap-6 md:flex">
              {PRIMARY_NAV_ITEMS.map((item) => {
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`relative py-1 text-[13.5px] font-medium whitespace-nowrap transition ${
                      active ? 'text-[#e8b48a]' : 'text-white/80 hover:text-white'
                    }`}
                  >
                    {t(item.key, item.label)}
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-0 -bottom-0.5 h-[2px] rounded-full bg-[#e8b48a]"
                      />
                    )}
                  </Link>
                );
              })}

              {/* Consolidated Operations Dropdown */}
              <div ref={opsMenuRef} className="relative">
                <button
                  type="button"
                  aria-expanded={opsOpen}
                  aria-haspopup="menu"
                  onClick={() => setOpsOpen((v) => !v)}
                  className={`relative inline-flex cursor-pointer items-center gap-1 py-1 text-[13.5px] font-medium whitespace-nowrap transition ${
                    isOpsRouteActive || opsOpen
                      ? 'text-[#e8b48a]'
                      : 'text-white/80 hover:text-white'
                  }`}
                >
                  <span>Operations</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform ${opsOpen ? 'rotate-180' : ''}`}
                  />
                  {isOpsRouteActive && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 -bottom-0.5 h-[2px] rounded-full bg-[#e8b48a]"
                    />
                  )}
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
                          className={`flex items-center gap-2.5 px-4 py-2.5 text-xs font-medium transition ${
                            active
                              ? 'bg-[#e8b48a]/15 text-[#e8b48a]'
                              : 'text-slate-200 hover:bg-white/[0.06] hover:text-white'
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5 shrink-0 opacity-85" />
                          <span>{t(item.key, item.label)}</span>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            </nav>
          </div>

          {/* Right: Language Selector + Alerts + Account Profile + Start Report */}
          <div className="flex items-center gap-2 sm:gap-3">
            <select
              aria-label="Interface Language"
              value={locale}
              onChange={(e) => setLocale(e.target.value as LocaleCode)}
              className="hidden h-8 cursor-pointer rounded-full border border-[#e8b48a]/25 bg-[#150b04]/75 px-2.5 font-mono text-[11px] font-medium text-[#e8b48a] outline-none sm:inline-flex"
            >
              {LOCALE_OPTIONS.map((opt) => (
                <option key={opt.code} value={opt.code} className="bg-[#150b04] text-white">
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
                className="relative flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-white/85 transition hover:bg-white/14 hover:text-white"
              >
                <Bell className="h-[17px] w-[17px]" aria-hidden="true" />
                {unreadCount > 0 && (
                  <span className="absolute top-0.5 right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#ff453a] px-1 font-mono text-[10px] font-semibold text-white shadow-sm">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="vg-panel-strong absolute right-0 mt-3 w-80 sm:w-96 overflow-hidden">
                  <div className="flex items-center justify-between border-b border-white/14 px-5 py-3.5">
                    <span className="text-sm font-semibold text-white">
                      Notifications ({unreadCount})
                    </span>
                    <div className="flex items-center gap-3">
                      {pushStatus === 'idle' && (
                        <button
                          type="button"
                          onClick={handleEnablePush}
                          className="cursor-pointer rounded-full border border-[#0a84ff]/50 bg-[#0a84ff]/20 px-2.5 py-0.5 text-[11px] font-medium text-[#64d2ff] hover:bg-[#0a84ff]/35"
                        >
                          Enable Push
                        </button>
                      )}
                      {pushStatus === 'enabled' && (
                        <span className="text-[11px] font-medium text-[#30d158]">Push live</span>
                      )}
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={markAllRead}
                          className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-[#64d2ff] hover:text-white"
                        >
                          <CheckCheck className="h-3.5 w-3.5" />
                          Read all
                        </button>
                      )}
                      <button
                        type="button"
                        aria-label="Close notifications"
                        onClick={() => setNotifOpen(false)}
                        className="cursor-pointer rounded-full bg-white/10 p-1 text-white/80 hover:bg-white/20"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="vg-scroll max-h-80 divide-y divide-white/10 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <p className="p-6 text-center text-xs text-white/60">No notifications.</p>
                    ) : (
                      notifications.map((n) => (
                        <Link
                          key={n.id}
                          href={n.report_id ? `/reports/${n.report_id}` : '/'}
                          onClick={() => setNotifOpen(false)}
                          className={`block px-5 py-3.5 transition hover:bg-white/10 ${
                            n.is_read ? 'opacity-70' : 'bg-[#0a84ff]/12'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-xs font-semibold text-white">{n.title}</p>
                            <span className="shrink-0 font-mono text-[10px] text-white/55">
                              {formatRelativeTime(n.created_at)}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-white/75 line-clamp-2">{n.body}</p>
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
                className="inline-flex h-9 items-center gap-2 rounded-full border border-[#e8b48a]/25 bg-[#150b04]/70 px-3 text-xs font-medium text-white transition hover:border-[#e8b48a]/60"
              >
                {user ? (
                  <>
                    {user.role === 'authority' ? (
                      <ShieldCheck className="h-3.5 w-3.5 text-[#e8b48a]" />
                    ) : user.role === 'field_worker' ? (
                      <HardHat className="h-3.5 w-3.5 text-[#ff9f0a]" />
                    ) : (
                      <UserIcon className="h-3.5 w-3.5 text-[#30d158]" />
                    )}
                    <span className="hidden max-w-36 truncate sm:inline">{user.name}</span>
                  </>
                ) : (
                  <>
                    <LogIn className="h-3.5 w-3.5 text-[#e8b48a]" />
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
                  className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-white/12 bg-[#150b04]/70 text-white/75 transition hover:border-rose-400/50 hover:text-rose-300"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <Link
              href="/report"
              className="hidden h-9 items-center rounded-full bg-[#e8b48a] px-4 text-xs font-semibold text-[#2a1406] shadow-[0_8px_20px_rgba(192,107,53,0.35)] transition hover:brightness-105 sm:inline-flex"
            >
              {t('nav.startReport', 'Start Report')}
            </Link>
          </div>
        </div>
      </header>

      {/* iOS Notification Banner Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="vg-panel-strong fixed right-4 bottom-24 z-50 w-80 p-4 md:bottom-6"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-[#64d2ff]">{toast.title}</p>
              <p className="mt-1 text-xs text-white/80">{toast.body}</p>
            </div>
            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={dismissToast}
              className="cursor-pointer rounded-full bg-white/10 p-1 text-white/70 hover:bg-white/20"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* iOS Floating Liquid Glass Tab Bar (Mobile) */}
      <nav
        aria-label="Mobile navigation"
        className="vg-pill fixed inset-x-4 bottom-4 z-50 grid grid-cols-5 p-1.5 md:hidden"
      >
        {MOBILE_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-full text-[11px] font-medium transition ${
                active ? 'ios-seg-active' : 'text-white/65'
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
