import { NextRequest, NextResponse } from 'next/server';
import { attachSessionCookie, sanitizeUser, signToken, verifyPassword } from '@/lib/server/auth';
import { checkRateLimitDistributed, getClientIp } from '@/lib/server/rateLimit';
import { loadState } from '@/lib/server/store';
import { verifyTotpCode } from '@/lib/server/totp';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const rl = await checkRateLimitDistributed({
    key: `login:${getClientIp(req)}`,
    limit: 15,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many sign-in attempts. Please wait a minute and try again.' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const body = await req.json().catch(() => ({}));
  const email = String(body.email || '').trim().toLowerCase().slice(0, 120);
  const password = String(body.password || '').slice(0, 128);
  const totpCode = String(body.totp_code || '').trim();
  if (!email || !password) {
    return NextResponse.json({ error: 'Email and password are required' }, { status: 400 });
  }

  const state = await loadState();
  const user = state.users.find((u) => u.email.toLowerCase() === email);
  if (!user || !verifyPassword(password, user.password_hash)) {
    return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 });
  }

  if (user.mfa_enabled && user.mfa_secret) {
    if (!totpCode) {
      return NextResponse.json(
        {
          error: 'Two-factor authenticator code required for this account.',
          mfa_required: true,
        },
        { status: 428 }
      );
    }
    if (!verifyTotpCode(user.mfa_secret, totpCode)) {
      return NextResponse.json({ error: 'Invalid authenticator 6-digit code' }, { status: 401 });
    }
  }

  const token = signToken(user);
  const res = NextResponse.json(
    { token, user: sanitizeUser(user) },
    { headers: { 'Cache-Control': 'no-store' } }
  );
  return attachSessionCookie(res, token);
}
