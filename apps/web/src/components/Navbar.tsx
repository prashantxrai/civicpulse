'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Bell,
  Building2,
  Camera,
  CheckCheck,
  HardHat,
  LogIn,
  Map as MapIcon,
  ShieldCheck,
  User as UserIcon,
  X,
} from 'lucide-react';
import { apiFetch, formatRelativeTime, type UserRole } from '@/lib/api';
import { useAuth } from '@/lib/auth';

const NAV_ITEMS = [
  { href: '/', label: 'Maps', icon: MapIcon },
  { href: '/report', label: 'Report', icon: Camera },
  { href: '/dashboard', label: 'Authority', icon: Building2 },
  { href: '/field', label: 'Field', icon: HardHat },
];

export function Navbar() {
  const pathname = usePathname();
  const { user, notifications, unreadCount, toast, loginDemo, markAllRead, dismissToast } =
    useAuth();
  const [notifOpen, setNotifOpen] = useState(false);
  const [switching, setSwitching] = useState<UserRole | null>(null);
  const [pushStatus, setPushStatus] = useState<'idle' | 'enabled' | 'unsupported'>('idle');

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

  const handleRoleSwitch = async (role: UserRole) => {
    setSwitching(role);
    try {
      await loginDemo(role);
    } finally {
      setSwitching(null);
    }
  };

  return (
    <>
      {/* iOS 26 Liquid Glass Floating Top Bar */}
      <header className="pointer-events-none fixed inset-x-0 top-3.5 z-50 px-3.5 sm:px-6">
        <div className="pointer-events-auto mx-auto flex max-w-[1440px] items-center justify-between gap-3">
          {/* Left Liquid Glass Capsule: Brand + iOS Tab Pills */}
          <div className="vg-pill flex h-13 items-center gap-1.5 px-2">
            <Link
              href="/"
              className="flex shrink-0 items-center gap-2.5 rounded-full py-1.5 pr-3 pl-2 transition hover:bg-white/10"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-b from-[#2896ff] to-[#0a84ff] shadow-[0_4px_14px_rgba(10,132,255,0.55),inset_0_1px_0_rgba(255,255,255,0.5)]">
                <span className="h-2 w-2 rounded-full bg-white" />
              </span>
              <span className="font-display text-[15px] font-semibold tracking-tight text-white">
                CivicPulse
              </span>
            </Link>

            <nav
              aria-label="Primary navigation"
              className="ios-seg-track hidden items-center gap-0.5 md:flex"
            >
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-medium whitespace-nowrap transition ${
                      active ? 'ios-seg-active' : 'text-white/70 hover:text-white'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          {/* Right Liquid Glass Capsule: Role Segmented Control + Alerts + Account */}
          <div className="vg-pill flex h-13 items-center gap-1.5 px-2">
            <div
              className="ios-seg-track hidden items-center lg:flex"
              role="group"
              aria-label="Switch active role"
            >
              {(
                [
                  { role: 'citizen', label: 'Citizen' },
                  { role: 'authority', label: 'Authority' },
                  { role: 'field_worker', label: 'Field' },
                ] as const
              ).map(({ role, label }) => {
                const isCurrent = user?.role === role;
                return (
                  <button
                    key={role}
                    type="button"
                    disabled={switching !== null}
                    onClick={() => handleRoleSwitch(role)}
                    className={`cursor-pointer rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap transition ${
                      isCurrent ? 'ios-seg-active' : 'text-white/65 hover:text-white'
                    }`}
                  >
                    {switching === role ? '…' : label}
                  </button>
                );
              })}
            </div>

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

            {/* Account Pill */}
            <Link
              href="/login"
              className="inline-flex h-9 items-center gap-2 rounded-full border border-white/18 bg-white/10 px-3 text-xs font-medium text-white transition hover:bg-white/18"
            >
              {user ? (
                <>
                  {user.role === 'authority' ? (
                    <ShieldCheck className="h-3.5 w-3.5 text-[#64d2ff]" />
                  ) : user.role === 'field_worker' ? (
                    <HardHat className="h-3.5 w-3.5 text-[#ff9f0a]" />
                  ) : (
                    <UserIcon className="h-3.5 w-3.5 text-[#30d158]" />
                  )}
                  <span className="hidden max-w-44 truncate sm:inline">{user.name}</span>
                </>
              ) : (
                <>
                  <LogIn className="h-3.5 w-3.5 text-[#64d2ff]" />
                  <span>Sign in</span>
                </>
              )}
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
        className="vg-pill fixed inset-x-4 bottom-4 z-50 grid grid-cols-4 p-1.5 md:hidden"
      >
        {NAV_ITEMS.map((item) => {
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
