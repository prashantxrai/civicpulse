import { NextRequest, NextResponse } from 'next/server';
import { extractBearerToken, verifyTokenActive } from '@/lib/server/auth';
import { checkRateLimit, getClientIp } from '@/lib/server/rateLimit';
import { loadState, saveState } from '@/lib/server/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ALLOWED_PUSH_HOST_SUFFIXES = [
  '.googleapis.com',
  '.push.apple.com',
  '.push.services.mozilla.com',
  '.notify.windows.com',
];

function isAllowedPushEndpoint(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase();
    return ALLOWED_PUSH_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix));
  } catch {
    return false;
  }
}

export async function POST(req: NextRequest) {
  const rl = checkRateLimit({
    key: `push-sub:${getClientIp(req)}`,
    limit: 20,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many subscription attempts. Try again shortly.' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const token = extractBearerToken(req);
  const payload = token ? await verifyTokenActive(token) : null;
  if (!payload) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const sub = body?.subscription;
  const endpoint = String(sub?.endpoint || '');
  const p256dh = String(sub?.keys?.p256dh || '');
  const auth = String(sub?.keys?.auth || '');

  if (
    !endpoint ||
    endpoint.length > 1024 ||
    !p256dh ||
    p256dh.length > 256 ||
    !auth ||
    auth.length > 128 ||
    !isAllowedPushEndpoint(endpoint)
  ) {
    return NextResponse.json(
      { error: 'Invalid or untrusted Web Push subscription endpoint' },
      { status: 400 }
    );
  }

  const state = await loadState(true);
  state.pushSubscriptions = state.pushSubscriptions.filter((s) => s.endpoint !== endpoint);
  state.pushSubscriptions.push({
    user_id: payload.sub,
    endpoint,
    keys: { p256dh, auth },
    created_at: new Date().toISOString(),
  });
  // Cap push subscriptions cleanly to avoid unbounded growth
  state.pushSubscriptions = state.pushSubscriptions.slice(-250);
  await saveState(state);

  return NextResponse.json({ ok: true, subscribed: true });
}
