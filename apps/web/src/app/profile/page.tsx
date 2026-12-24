'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  KeyRound,
  MailCheck,
  QrCode,
  ShieldAlert,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import { apiFetch, formatRelativeTime, STATUS_LABELS, type CivicReport, type User } from '@/lib/api';
import { useAuth } from '@/lib/auth';

export default function ProfileSecurityPage() {
  const { user, refreshNotifications } = useAuth();
  const [profile, setProfile] = useState<User | null>(user);
  const [myReports, setMyReports] = useState<CivicReport[]>([]);
  const [loading, setLoading] = useState(true);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  // TOTP 2FA setup state
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [totpSecret, setTotpSecret] = useState<string | null>(null);
  const [totpConfirmCode, setTotpConfirmCode] = useState('');
  const [disablePw, setDisablePw] = useState('');

  const [banner, setBanner] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ user: User; my_reports: CivicReport[] }>('/api/profile');
      setProfile(res.user);
      setMyReports(res.my_reports);
      setName(res.user.name);
      setPhone(res.user.phone || '');
    } catch {
      setProfile(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProfile();
  }, [loadProfile, user?.id]);

  if (!loading && !profile) {
    return (
      <div className="mx-auto max-w-xl px-4 pt-28 pb-24 text-center">
        <div className="vg-panel-strong space-y-4 p-8">
          <UserIcon className="mx-auto h-10 w-10 text-[#ff4f00]" />
          <h1 className="font-display text-2xl font-bold text-slate-900">Sign in required</h1>
          <p className="text-xs text-slate-600">
            Authenticate to manage your PostgreSQL civic profile, WhatsApp alert number, password, and 2FA settings.
          </p>
          <Link href="/login?next=/profile" className="vg-btn-primary inline-flex text-xs">
            Sign in at /login
          </Link>
        </div>
      </div>
    );
  }

  const runAction = async (key: string, payload: Record<string, unknown>, successMsg?: string) => {
    setBusy(key);
    setBanner(null);
    setError(null);
    try {
      const res = await apiFetch<{
        ok: boolean;
        user?: User;
        secret?: string;
        qr_data_url?: string;
        message?: string;
      }>('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      if (res.user) setProfile(res.user);
      if (res.qr_data_url && res.secret) {
        setQrDataUrl(res.qr_data_url);
        setTotpSecret(res.secret);
      }
      if (successMsg || res.message) {
        setBanner(res.message || successMsg || 'Updated cleanly.');
      }
      void refreshNotifications();
      return res;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed');
      return null;
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 pt-24 pb-28 sm:px-6 md:pb-12">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-900/10 pb-5">
        <div>
          <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-[#ff4f00]">
            [ Account &amp; Two-Factor Security ] Neon PostgreSQL Identity
          </span>
          <h1 className="mt-1 font-display text-3xl font-bold text-slate-950 sm:text-4xl">
            Profile &amp; <span className="text-[#0b2b26]">security</span>
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Update contact details, verify email, rotate credentials, and protect your account with TOTP 2FA.
          </p>
        </div>

        {profile && (
          <div className="spruce-deck flex items-center gap-3 px-4 py-2.5 text-xs">
            <span className="font-mono font-semibold text-[#22d3ee]">Civic Score: {profile.civic_score}</span>
            <span className="h-3 w-px bg-white/15" />
            <span className="font-semibold uppercase text-white">{profile.role.replace('_', ' ')}</span>
          </div>
        )}
      </div>

      {banner && (
        <div role="status" className="spruce-deck border-emerald-400/35 px-5 py-3 text-xs text-emerald-200">
          {banner}
        </div>
      )}
      {error && (
        <div role="alert" className="vg-panel-strong border-rose-500/35 bg-rose-50 px-5 py-3 text-xs font-medium text-rose-800">
          {error}
        </div>
      )}

      {profile && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Contact & Password */}
          <div className="space-y-6 lg:col-span-6">
            <section className="vg-panel space-y-4 p-6">
              <div className="flex items-center justify-between border-b border-slate-900/10 pb-3">
                <h2 className="text-sm font-bold text-slate-900">Identity &amp; WhatsApp Alerts</h2>
                {profile.email_verified ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                    <MailCheck className="h-3 w-3" /> Email Verified
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={busy === 'verify_email'}
                    onClick={() =>
                      void runAction('verify_email', { action: 'verify_email' }, 'Email verified cleanly.')
                    }
                    className="vg-btn-glass min-h-7 px-2.5 text-[11px] font-semibold text-[#ff4f00]"
                  >
                    Verify Email
                  </button>
                )}
              </div>

              <div className="space-y-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700">Email</label>
                  <input type="email" disabled value={profile.email} className="vg-input mt-1 opacity-60 text-xs" />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">Full Name</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="vg-input mt-1 text-xs"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">WhatsApp / SMS Phone (+91)</label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91-98450-11223"
                    className="vg-input mt-1 font-mono text-xs"
                  />
                </div>
                <button
                  type="button"
                  disabled={busy === 'save'}
                  onClick={() =>
                    void runAction(
                      'save',
                      { action: 'update_profile', name, phone },
                      'Profile saved permanently to PostgreSQL.'
                    )
                  }
                  className="vg-btn-primary text-xs"
                >
                  {busy === 'save' ? 'Saving…' : 'Save Profile'}
                </button>
              </div>
            </section>

            <section className="vg-panel space-y-4 p-6">
              <div className="flex items-center gap-2 border-b border-slate-900/10 pb-3">
                <KeyRound className="h-4 w-4 text-[#ff4f00]" />
                <h2 className="text-sm font-bold text-slate-900">Change Password</h2>
              </div>
              <div className="space-y-3">
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Current password"
                  className="vg-input text-xs"
                />
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="New password (minimum 8 characters)"
                  className="vg-input text-xs"
                />
                <button
                  type="button"
                  disabled={busy === 'pw'}
                  onClick={async () => {
                    const res = await runAction('pw', {
                      action: 'change_password',
                      current_password: currentPassword,
                      new_password: newPassword,
                    });
                    if (res?.ok) {
                      setCurrentPassword('');
                      setNewPassword('');
                    }
                  }}
                  className="vg-btn-glass text-xs"
                >
                  {busy === 'pw' ? 'Updating…' : 'Update Password'}
                </button>
              </div>
            </section>
          </div>

          {/* Right: TOTP 2FA + My Civic Tickets */}
          <div className="space-y-6 lg:col-span-6">
            <section className="vg-panel space-y-4 p-6">
              <div className="flex items-center justify-between border-b border-slate-900/10 pb-3">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  <h2 className="text-sm font-bold text-slate-900">Two-Factor Authenticator (TOTP 2FA)</h2>
                </div>
                {profile.mfa_enabled ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 font-mono text-[10px] font-bold text-emerald-800">
                    <CheckCircle2 className="h-3 w-3" /> ACTIVE
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 font-mono text-[10px] font-bold text-amber-800">
                    <ShieldAlert className="h-3 w-3" /> OFF
                  </span>
                )}
              </div>

              {!profile.mfa_enabled ? (
                <div className="space-y-3 text-xs text-slate-600">
                  <p>
                    Protect municipal commissioner or citizen accounts with any RFC-6238 authenticator app (Google Authenticator, 1Password, Authy).
                  </p>
                  {!qrDataUrl ? (
                    <button
                      type="button"
                      disabled={busy === 'setup_mfa'}
                      onClick={() => void runAction('setup_mfa', { action: 'setup_mfa' })}
                      className="vg-btn-primary text-xs"
                    >
                      <QrCode className="h-4 w-4" />
                      {busy === 'setup_mfa' ? 'Generating Secret…' : 'Set Up Authenticator 2FA'}
                    </button>
                  ) : (
                    <div className="vg-cell space-y-3 p-4">
                      <div className="flex flex-col items-center gap-3 sm:flex-row">
                        <img
                          src={qrDataUrl}
                          alt="Scan TOTP 2FA QR Code"
                          className="h-32 w-32 rounded-xl border border-slate-900/15 bg-white p-1"
                        />
                        <div className="space-y-1.5 text-xs">
                          <p className="font-bold text-slate-900">Scan QR with Authenticator App</p>
                          <p className="font-mono text-[11px] font-semibold text-[#ff4f00] break-all">
                            Secret: {totpSecret}
                          </p>
                          <div className="flex gap-2 pt-1">
                            <input
                              type="text"
                              inputMode="numeric"
                              maxLength={6}
                              value={totpConfirmCode}
                              onChange={(e) => setTotpConfirmCode(e.target.value)}
                              placeholder="6-digit code"
                              className="vg-input min-h-9 w-36 font-mono text-xs"
                            />
                            <button
                              type="button"
                              disabled={busy === 'enable_mfa'}
                              onClick={async () => {
                                const res = await runAction(
                                  'enable_mfa',
                                  { action: 'enable_mfa', totp_code: totpConfirmCode },
                                  'Two-Factor Authentication enabled cleanly!'
                                );
                                if (res?.ok) {
                                  setQrDataUrl(null);
                                  setTotpConfirmCode('');
                                }
                              }}
                              className="vg-btn-primary min-h-9 px-3 text-xs"
                            >
                              Verify &amp; Enable
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-3 text-xs text-slate-600">
                  <p className="font-semibold text-emerald-700">
                    Your account is guarded by TOTP two-factor verification during every sign-in.
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="password"
                      value={disablePw}
                      onChange={(e) => setDisablePw(e.target.value)}
                      placeholder="Enter password to disable 2FA"
                      className="vg-input min-h-9 flex-1 text-xs"
                    />
                    <button
                      type="button"
                      disabled={busy === 'disable_mfa'}
                      onClick={() =>
                        void runAction(
                          'disable_mfa',
                          { action: 'disable_mfa', current_password: disablePw },
                          '2FA disabled.'
                        )
                      }
                      className="vg-btn-glass min-h-9 px-3 text-xs text-rose-700"
                    >
                      Disable 2FA
                    </button>
                  </div>
                </div>
              )}
            </section>

            <section className="vg-panel space-y-3 p-6">
              <div className="flex items-center justify-between border-b border-slate-900/10 pb-3">
                <h2 className="text-sm font-bold text-slate-900">Your Activity &amp; Tickets ({myReports.length})</h2>
                <Link href="/report" className="font-mono text-xs font-semibold text-[#ff4f00] hover:underline">
                  + New Report
                </Link>
              </div>
              <div className="max-h-72 space-y-2 overflow-y-auto">
                {myReports.length === 0 ? (
                  <p className="py-4 text-xs text-slate-500">No linked reports yet.</p>
                ) : (
                  myReports.map((r) => (
                    <Link
                      key={r.id}
                      href={`/reports/${r.id}`}
                      className="vg-cell flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs hover:border-[#ff4f00]/40"
                    >
                      <div className="min-w-0">
                        <span className="font-mono font-bold text-[#0b2b26]">{r.ticket_code}</span>
                        <p className="truncate font-semibold text-slate-900">{r.title}</p>
                        <p className="text-[10px] text-slate-500">
                          {r.ward_name} · {formatRelativeTime(r.created_at)}
                        </p>
                      </div>
                      <span className="shrink-0 font-mono text-[10px] font-medium text-slate-600">
                        {STATUS_LABELS[r.status] || r.status}
                      </span>
                    </Link>
                  ))
                )}
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
