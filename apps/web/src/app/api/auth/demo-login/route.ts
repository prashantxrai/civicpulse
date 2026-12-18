import { NextRequest, NextResponse } from 'next/server';
import type { UserRole } from '@/lib/api';
import { attachSessionCookie, sanitizeUser, signToken } from '@/lib/server/auth';
import { checkRateLimitDistributed, getClientIp } from '@/lib/server/rateLimit';
import { loadState } from '@/lib/server/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ALLOWED_ROLES: UserRole[] = ['citizen', 'authority', 'field_worker'];

export async function POST(req: NextRequest) {
  if (process.env.DISABLE_DEMO_LOGIN === 'true') {
    return NextResponse.json(
      { error: 'Demo passwordless switching is disabled in strict mode' },
      { status: 403 }
    );
  }

  const rl = await checkRateLimitDistributed({
    key: `demo-login:${getClientIp(req)}`,
    limit: 25,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many demo login requests. Please wait a minute and retry.' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const body = await req.json().catch(() => ({}));
  const role = (body.role || 'citizen') as UserRole;
  if (!ALLOWED_ROLES.includes(role)) {
    return NextResponse.json({ error: 'Invalid role requested' }, { status: 400 });
  }

  const state = await loadState();
  const user = state.users.find((u) => u.role === role);
  if (!user) {
    return NextResponse.json({ error: 'Demo account unavailable' }, { status: 404 });
  }
  const token = signToken(user);
  const res = NextResponse.json(
    { token, user: sanitizeUser(user) },
    { headers: { 'Cache-Control': 'no-store' } }
  );
  return attachSessionCookie(res, token);
}
