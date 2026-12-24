import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { attachSessionCookie, hashPassword, sanitizeUser, signToken } from '@/lib/server/auth';
import { dispatchTransactionalEmail } from '@/lib/server/email';
import { isPostgresConfigured } from '@/lib/server/pgStore';
import { checkRateLimitDistributed, getClientIp } from '@/lib/server/rateLimit';
import { loadState, saveState } from '@/lib/server/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(req: NextRequest) {
  const rl = await checkRateLimitDistributed({
    key: `register:${getClientIp(req)}`,
    limit: 10,
    windowMs: 600_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many account registrations from this network. Please try again later.' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const body = await req.json().catch(() => ({}));
  const name = String(body.name || '').trim().slice(0, 80);
  const email = String(body.email || '').trim().toLowerCase().slice(0, 120);
  const password = String(body.password || '').slice(0, 128);
  // Public self-registration always creates citizen accounts; municipal roles are provisioned server-side.
  const role = 'citizen' as const;

  if (!name || !EMAIL_RE.test(email) || password.length < 6) {
    return NextResponse.json(
      { error: 'Name, valid email, and password (6–128 chars) are required' },
      { status: 400 }
    );
  }

  const state = await loadState(true);
  if (state.users.some((u) => u.email.toLowerCase() === email)) {
    return NextResponse.json({ error: 'An account with this email already exists' }, { status: 409 });
  }

  const newUser = {
    id: `usr-${crypto.randomUUID().slice(0, 8)}`,
    name,
    email,
    role,
    phone: body.phone ? String(body.phone).slice(0, 32) : null,
    department: null,
    ward_id: 'ward-01',
    civic_score: 50,
    email_verified: false,
    mfa_enabled: false,
    password_hash: hashPassword(password),
  };

  state.users.push(newUser);
  if (!isPostgresConfigured()) {
    state.users = state.users.slice(-200);
  }
  await saveState(state);

  void dispatchTransactionalEmail({
    to: newUser.email,
    subject: 'Welcome to CivicPulse · Account Created',
    text: `Welcome ${newUser.name}! Your permanent Citizen account is active on CivicPulse.`,
  });

  const token = signToken(newUser);
  const res = NextResponse.json(
    { token, user: sanitizeUser(newUser) },
    { status: 201, headers: { 'Cache-Control': 'no-store' } }
  );
  return attachSessionCookie(res, token);
}
