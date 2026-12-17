import { NextRequest, NextResponse } from 'next/server';
import { extractBearerToken, verifyToken } from '@/lib/server/auth';
import { loadState, saveState } from '@/lib/server/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const token = extractBearerToken(req);
  const payload = token ? verifyToken(token) : null;
  if (!payload) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const sub = body?.subscription;
  if (!sub?.endpoint || !sub?.keys?.p256dh || !sub?.keys?.auth) {
    return NextResponse.json({ error: 'Invalid push subscription object' }, { status: 400 });
  }

  const state = await loadState(true);
  state.pushSubscriptions = state.pushSubscriptions.filter((s) => s.endpoint !== sub.endpoint);
  state.pushSubscriptions.push({
    user_id: payload.sub,
    endpoint: String(sub.endpoint),
    keys: {
      p256dh: String(sub.keys.p256dh),
      auth: String(sub.keys.auth),
    },
    created_at: new Date().toISOString(),
  });
  await saveState(state);

  return NextResponse.json({ ok: true, subscribed: true });
}
