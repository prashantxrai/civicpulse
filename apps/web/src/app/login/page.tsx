'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { HardHat, LogOut, ShieldCheck, User as UserIcon } from 'lucide-react';
import type { UserRole } from '@/lib/api';
import { useAuth } from '@/lib/auth';

export default function LoginPage() {
  const router = useRouter();
  const { user, loginDemo, loginCredentials, registerAccount, logout } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === 'login') {
        await loginCredentials(email, password);
      } else {
        await registerAccount({ name, email, password, role: 'citizen' });
      }
      router.push('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setBusy(false);
    }
  };

  const handleQuickDemo = async (demoRole: UserRole) => {
    setBusy(true);
    try {
      await loginDemo(demoRole);
      if (demoRole === 'authority') router.push('/dashboard');
      else if (demoRole === 'field_worker') router.push('/field');
      else router.push('/');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 pt-24 pb-24 sm:px-6 md:pb-12">
      <div className="border-b border-white/10 pb-5">
        <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#64d2ff]">
          [ Access Control ] Municipal RBAC · Engineered by Prashant Rai, CSE Engineer
        </span>
        <h1 className="mt-1.5 font-display text-3xl font-semibold text-white sm:text-4xl">
          Sign in to <em className="font-serif-accent">CivicPulse</em>
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Switch instantly between demo municipal roles or authenticate with JWT credentials.
        </p>
      </div>

      {user && (
        <div className="vg-panel-strong flex flex-wrap items-center justify-between gap-3 border-emerald-400/30 p-4">
          <div className="text-sm text-slate-200">
            Signed in as <strong className="text-white">{user.name}</strong> ({user.email}) ·{' '}
            <span className="text-sky-300">{user.role.replace('_', ' ')}</span>
          </div>
          <button type="button" onClick={logout} className="vg-btn-glass min-h-8 px-3 text-xs">
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="space-y-3 lg:col-span-7">
          <h2 className="text-sm font-semibold text-slate-300">Demo accounts</h2>
          <div className="vg-panel divide-y divide-white/10 overflow-hidden">
            <div className="flex items-center justify-between gap-4 p-5">
              <div className="flex items-start gap-3">
                <UserIcon className="mt-0.5 h-4 w-4 text-emerald-400" />
                <div>
                  <p className="text-sm font-semibold text-white">Aarav Sharma — Citizen</p>
                  <p className="mt-0.5 font-mono text-[11px] text-sky-300/80">
                    citizen@civicpulse.in
                  </p>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Report geo-tagged issues, upvote duplicates, and verify repairs.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleQuickDemo('citizen')}
                className="vg-btn-glass min-h-8 shrink-0 px-3.5 text-xs"
              >
                Enter
              </button>
            </div>

            <div className="flex items-center justify-between gap-4 p-5">
              <div className="flex items-start gap-3">
                <ShieldCheck className="mt-0.5 h-4 w-4 text-sky-400" />
                <div>
                  <p className="text-sm font-semibold text-white">
                    Rajesh Kulkarni, IAS — Authority
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] text-sky-300/80">
                    authority@civicpulse.in
                  </p>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Monitor ward hotspots, assign engineers, and track SLA metrics.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleQuickDemo('authority')}
                className="vg-btn-glass min-h-8 shrink-0 px-3.5 text-xs"
              >
                Enter
              </button>
            </div>

            <div className="flex items-center justify-between gap-4 p-5">
              <div className="flex items-start gap-3">
                <HardHat className="mt-0.5 h-4 w-4 text-amber-400" />
                <div>
                  <p className="text-sm font-semibold text-white">
                    Vikram Nair (Roads) — Field engineer
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] text-sky-300/80">
                    field@civicpulse.in
                  </p>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Open assigned GPS jobs and upload verified after-repair photos.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleQuickDemo('field_worker')}
                className="vg-btn-glass min-h-8 shrink-0 px-3.5 text-xs"
              >
                Enter
              </button>
            </div>
          </div>
        </section>

        <section className="vg-panel-strong p-6 lg:col-span-5">
          <div className="mb-5 grid grid-cols-2 rounded-full border border-white/10 bg-white/4 p-1">
            <button
              type="button"
              onClick={() => setMode('login')}
              className={`cursor-pointer rounded-full py-1.5 text-xs font-semibold transition ${
                mode === 'login' ? 'bg-white text-slate-950' : 'text-slate-400 hover:text-white'
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => setMode('register')}
              className={`cursor-pointer rounded-full py-1.5 text-xs font-semibold transition ${
                mode === 'register' ? 'bg-white text-slate-950' : 'text-slate-400 hover:text-white'
              }`}
            >
              Register
            </button>
          </div>

          {error && (
            <p className="mb-4 rounded-xl border border-rose-400/35 bg-rose-500/10 p-3 text-xs text-rose-200">
              {error}
            </p>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label className="block text-xs font-medium text-slate-300">Full name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Priya Sharma"
                  className="vg-input mt-1"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-300">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="citizen@civicpulse.in"
                className="vg-input mt-1"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300">Password</label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="vg-input mt-1"
              />
            </div>

            {mode === 'register' && (
              <p className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-[11px] text-slate-400">
                New accounts are registered as <span className="text-emerald-300">Citizen</span>.
                Municipal authority &amp; field engineer credentials are provisioned centrally.
              </p>
            )}

            <button type="submit" disabled={busy} className="vg-btn-primary min-h-11 w-full">
              {busy ? 'Authenticating…' : mode === 'login' ? 'Sign in' : 'Create citizen account'}
            </button>
          </form>

          <p className="mt-4 text-xs text-slate-400">
            Demo password: <code className="font-mono text-slate-200">CivicPulse@2026</code>
          </p>
        </section>
      </div>
    </div>
  );
}
