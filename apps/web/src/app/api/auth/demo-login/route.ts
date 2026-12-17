import { NextRequest, NextResponse } from 'next/server';
import { sanitizeUser, signToken } from '@/lib/server/auth';
import { loadState } from '@/lib/server/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  if (process.env.DISABLE_DEMO_LOGIN === 'true') {
    return NextResponse.json(
      { error: 'Demo passwordless switching is disabled in strict mode' },
      { status: 403 }
    );
  }

  const body = await req.json().catch(() => ({}));
  const role = body.role || 'citizen';
  const state = await loadState();
  const user = state.users.find((u) => u.role === role) || state.users[0];
  if (!user) {
    return NextResponse.json({ error: 'Demo account unavailable' }, { status: 404 });
  }
  const token = signToken(user);
  return NextResponse.json({ token, user: sanitizeUser(user) });
}
