'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Database, HardHat, KeyRound, LogOut, ShieldCheck, User as UserIcon } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth';

export default function LoginPage() {
  const router = useRouter();
  const { user, loginCredentials, registerAccount, logout } = useAuth();
  const [mode, setMode] = useState<'login' | 'register' | 'reset'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [mfaPrompt, setMfaPrompt] = useState(false);

  // Password reset state
  const [resetToken, setResetToken] = useState('');
  const [resetNewPw, setResetNewPw] = useState('');
  const [resetRequested, setResetRequested] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const nextUrl =
        typeof window !== 'undefined'
          ? new URLSearchParams(window.location.search).get('next')
          : null;
      const safeNext = nextUrl && nextUrl.startsWith('/') && !nextUrl.startsWith('//') ? nextUrl : null;

      if (mode === 'login') {
        await loginCredentials(email, password, mfaPrompt ? totpCode : undefined);
        if (safeNext) router.push(safeNext);
        else if (email.trim().toLowerCase() === 'authority@civicpulse.in') router.push('/dashboard');
        else if (email.trim().toLowerCase() === 'field@civicpulse.in') router.push('/field');
        else router.push('/');
      } else if (mode === 'register') {
        await registerAccount({ name, email, password, role: 'citizen' });
        router.push(safeNext || '/');
      } else if (mode === 'reset') {
        if (!resetRequested) {
          const res = await apiFetch<{ message: string; delivery_channel: string }>(
            '/api/auth/password-reset',
            { method: 'POST', body: JSON.stringify({ action: 'request', email }) }
          );
          setResetRequested(true);
          setNotice(`${res.message} (Channel: ${res.delivery_channel})`);
        } else {
          const res = await apiFetch<{ message: string }>('/api/auth/password-reset', {
            method: 'POST',
            body: JSON.stringify({
              action: 'confirm',
              token: resetToken,
              new_password: resetNewPw,
            }),
          });
          setNotice(res.message);
          setMode('login');
          setResetRequested(false);
        }
      }
    } catch (err) {
      const maybeMfa = err as Error & { mfaRequired?: boolean };
      if (maybeMfa.mfaRequired) {
        setMfaPrompt(true);
      }
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setBusy(false);
    }
  };

  const fillProvisionedAccount = (targetEmail: string) => {
    setMode('login');
    setEmail(targetEmail);
    setPassword('');
    setMfaPrompt(false);
    setError(null);
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 pt-24 pb-28 sm:px-6 md:pb-12">
      <div className="border-b border-slate-900/10 pb-5">
        <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-[#ff4f00]">
          [ Municipal Identity &amp; RBAC ] Neon PostgreSQL Auth · TOTP 2FA Ready
        </span>
        <h1 className="mt-1.5 font-display text-3xl font-bold text-slate-950 sm:text-4xl">
          Sign in to <span className="text-[#0b2b26]">CivicPulse</span>
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Authenticate with your permanent PostgreSQL account, recover passwords, or register as a verified citizen reporter.
        </p>
      </div>

      {user && (
        <div className="spruce-deck flex flex-wrap items-center justify-between gap-3 border-emerald-400/30 p-4">
          <div className="text-sm text-emerald-100">
            Active session: <strong className="text-white">{user.name}</strong> ({user.email}) ·{' '}
            <span className="text-[#22d3ee]">{user.role.replace('_', ' ')}</span>
          </div>
          <div className="flex items-center gap-2">
            <Link href="/profile" className="vg-btn-glass min-h-8 px-3 text-xs">
              Profile &amp; 2FA
            </Link>
            <button type="button" onClick={logout} className="vg-btn-glass min-h-8 px-3 text-xs">
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="vg-panel-strong p-6 lg:col-span-7">
          <div className="ios-seg-track mb-5 grid grid-cols-3 p-1">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`cursor-pointer rounded-full py-2 text-xs font-semibold transition ${
                mode === 'login' ? 'ios-seg-active' : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`cursor-pointer rounded-full py-2 text-xs font-semibold transition ${
                mode === 'register' ? 'ios-seg-active' : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              Create Account
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('reset');
                setError(null);
              }}
              className={`cursor-pointer rounded-full py-2 text-xs font-semibold transition ${
                mode === 'reset' ? 'ios-seg-active' : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              Reset Password
            </button>
          </div>

          {notice && (
            <p className="mb-4 rounded-xl border border-emerald-500/30 bg-emerald-50 p-3 text-xs font-medium text-emerald-800">
              {notice}
            </p>
          )}
          {error && (
            <p className="mb-4 rounded-xl border border-rose-500/30 bg-rose-50 p-3 text-xs font-medium text-rose-800">
              {error}
            </p>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700">Full name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter your full name"
                  className="vg-input mt-1"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700">Email address</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@domain.com"
                className="vg-input mt-1"
              />
            </div>

            {mode !== 'reset' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700">Password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="vg-input mt-1"
                />
              </div>
            )}

            {mode === 'login' && mfaPrompt && (
              <div>
                <label className="block text-xs font-semibold text-[#ff4f00]">
                  Authenticator 6-Digit 2FA Code
                </label>
                <input
                  type="text"
                  required
                  inputMode="numeric"
                  maxLength={6}
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value)}
                  placeholder="123456"
                  className="vg-input mt-1 font-mono"
                />
              </div>
            )}

            {mode === 'reset' && resetRequested && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Single-Use Reset Token (from email/outbox)
                  </label>
                  <input
                    type="text"
                    required
                    value={resetToken}
                    onChange={(e) => setResetToken(e.target.value)}
                    placeholder="Paste hex reset token"
                    className="vg-input mt-1 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    New Password (min 8 chars)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={resetNewPw}
                    onChange={(e) => setResetNewPw(e.target.value)}
                    placeholder="••••••••"
                    className="vg-input mt-1"
                  />
                </div>
              </>
            )}

            <button type="submit" disabled={busy} className="vg-btn-primary min-h-11 w-full">
              {mode === 'reset' ? <KeyRound className="h-4 w-4" /> : null}
              {busy
                ? 'Processing…'
                : mode === 'login'
                  ? mfaPrompt
                    ? 'Verify 2FA & Sign In'
                    : 'Sign in'
                  : mode === 'register'
                    ? 'Create permanent account'
                    : resetRequested
                      ? 'Confirm Password Reset'
                      : 'Request Reset Token'}
            </button>
          </form>
        </section>

        <section className="space-y-3 lg:col-span-5">
          <details className="vg-panel overflow-hidden" open>
            <summary className="flex cursor-pointer items-center gap-2 border-b border-slate-900/10 bg-slate-50/70 px-4 py-3 text-xs font-bold text-slate-800">
              <Database className="h-3.5 w-3.5 text-emerald-600" />
              Authorized Municipal Directory (PostgreSQL)
            </summary>
            <div className="divide-y divide-slate-900/8">
              <div className="flex items-center justify-between gap-3 p-4">
                <div className="flex items-start gap-2.5">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#0b2b26]" />
                  <div>
                    <p className="text-xs font-bold text-slate-900">Municipal Commissioner (IAS)</p>
                    <p className="font-mono text-[11px] font-medium text-[#0b2b26]">authority@civicpulse.in</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => fillProvisionedAccount('authority@civicpulse.in')}
                  className="vg-btn-glass min-h-8 shrink-0 px-3 text-[11px]"
                >
                  Use Email
                </button>
              </div>

              <div className="flex items-center justify-between gap-3 p-4">
                <div className="flex items-start gap-2.5">
                  <HardHat className="mt-0.5 h-4 w-4 shrink-0 text-[#ff4f00]" />
                  <div>
                    <p className="text-xs font-bold text-slate-900">Field Division Engineer</p>
                    <p className="font-mono text-[11px] font-medium text-[#0b2b26]">field@civicpulse.in</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => fillProvisionedAccount('field@civicpulse.in')}
                  className="vg-btn-glass min-h-8 shrink-0 px-3 text-[11px]"
                >
                  Use Email
                </button>
              </div>

              <div className="flex items-center justify-between gap-3 p-4">
                <div className="flex items-start gap-2.5">
                  <UserIcon className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <div>
                    <p className="text-xs font-bold text-slate-900">Verified Citizen Account</p>
                    <p className="font-mono text-[11px] font-medium text-[#0b2b26]">citizen@civicpulse.in</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => fillProvisionedAccount('citizen@civicpulse.in')}
                  className="vg-btn-glass min-h-8 shrink-0 px-3 text-[11px]"
                >
                  Use Email
                </button>
              </div>
            </div>
          </details>
          <p className="text-[11px] text-slate-500">
            All sessions are issued with <code className="font-mono">jti</code> token revocation tracking and <code className="font-mono">HttpOnly</code> cookies. Enable TOTP 2FA under <Link href="/profile" className="font-semibold text-[#ff4f00] hover:underline">/profile</Link>.
          </p>
        </section>
      </div>
    </div>
  );
}
