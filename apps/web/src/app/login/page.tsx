'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Database, HardHat, LogOut, ShieldCheck, User as UserIcon } from 'lucide-react';
import { useAuth } from '@/lib/auth';

export default function LoginPage() {
  const router = useRouter();
  const { user, loginCredentials, registerAccount, logout } = useAuth();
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
        const nextUrl =
          typeof window !== 'undefined'
            ? new URLSearchParams(window.location.search).get('next')
            : null;
        if (nextUrl && nextUrl.startsWith('/') && !nextUrl.startsWith('//')) {
          router.push(nextUrl);
        } else if (email.trim().toLowerCase() === 'authority@civicpulse.in') {
          router.push('/dashboard');
        } else if (email.trim().toLowerCase() === 'field@civicpulse.in') {
          router.push('/field');
        } else {
          router.push('/');
        }
      } else {
        await registerAccount({ name, email, password, role: 'citizen' });
        const nextUrl =
          typeof window !== 'undefined'
            ? new URLSearchParams(window.location.search).get('next')
            : null;
        router.push(nextUrl && nextUrl.startsWith('/') && !nextUrl.startsWith('//') ? nextUrl : '/');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setBusy(false);
    }
  };

  const fillProvisionedAccount = (targetEmail: string) => {
    setMode('login');
    setEmail(targetEmail);
    setPassword('');
    setError(null);
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 pt-24 pb-24 sm:px-6 md:pb-12">
      <div className="border-b border-white/10 pb-5">
        <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#e8b48a]">
          [ Municipal Identity &amp; RBAC ] Neon PostgreSQL Auth · Prashant Rai, CSE Engineer
        </span>
        <h1 className="mt-1.5 font-display text-3xl font-semibold text-white sm:text-4xl">
          Sign in to <em className="font-serif-accent">CivicPulse</em>
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Authenticate with your permanent PostgreSQL account or register as a verified citizen reporter.
        </p>
      </div>

      {user && (
        <div className="vg-panel-strong flex flex-wrap items-center justify-between gap-3 border-emerald-400/30 p-4">
          <div className="text-sm text-slate-200">
            Active session: <strong className="text-white">{user.name}</strong> ({user.email}) ·{' '}
            <span className="text-sky-300">{user.role.replace('_', ' ')}</span>
          </div>
          <button type="button" onClick={logout} className="vg-btn-glass min-h-8 px-3 text-xs">
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="vg-panel-strong p-6 lg:col-span-7">
          <div className="mb-5 grid grid-cols-2 rounded-full border border-white/10 bg-white/4 p-1">
            <button
              type="button"
              onClick={() => setMode('login')}
              className={`cursor-pointer rounded-full py-2 text-xs font-semibold transition ${
                mode === 'login' ? 'bg-[#e8b48a] text-[#2a1406]' : 'text-slate-300 hover:text-white'
              }`}
            >
              Sign in with Email
            </button>
            <button
              type="button"
              onClick={() => setMode('register')}
              className={`cursor-pointer rounded-full py-2 text-xs font-semibold transition ${
                mode === 'register' ? 'bg-[#e8b48a] text-[#2a1406]' : 'text-slate-300 hover:text-white'
              }`}
            >
              Create Citizen Account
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
                  placeholder="Enter your full name"
                  className="vg-input mt-1"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-300">Email address</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@domain.com"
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
                placeholder="Minimum 6 characters"
                className="vg-input mt-1"
              />
            </div>

            {mode === 'register' && (
              <p className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-[11px] text-slate-400">
                Your account is stored permanently in Neon PostgreSQL with <code className="font-mono">scrypt</code> password hashing and <code className="font-mono">HttpOnly</code> session cookies.
              </p>
            )}

            <button type="submit" disabled={busy} className="vg-btn-primary min-h-11 w-full">
              {busy ? 'Authenticating…' : mode === 'login' ? 'Sign in' : 'Create permanent account'}
            </button>
          </form>
        </section>

        <section className="space-y-3 lg:col-span-5">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-300">
            <Database className="h-3.5 w-3.5 text-emerald-400" />
            Provisioned Municipal Directory (PostgreSQL)
          </div>
          <div className="vg-panel divide-y divide-white/10 overflow-hidden">
            <div className="flex items-center justify-between gap-3 p-4">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
                <div>
                  <p className="text-xs font-semibold text-white">Municipal Commissioner (IAS)</p>
                  <p className="font-mono text-[11px] text-sky-300/85">authority@civicpulse.in</p>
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
                <HardHat className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                <div>
                  <p className="text-xs font-semibold text-white">Field Division Engineer</p>
                  <p className="font-mono text-[11px] text-sky-300/85">field@civicpulse.in</p>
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
                <UserIcon className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                <div>
                  <p className="text-xs font-semibold text-white">Verified Citizen Account</p>
                  <p className="font-mono text-[11px] text-sky-300/85">citizen@civicpulse.in</p>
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
          <p className="text-[11px] text-slate-400">
            Select any provisioned municipal directory entry to populate credentials, or register a new citizen profile on the left.
          </p>
        </section>
      </div>
    </div>
  );
}
