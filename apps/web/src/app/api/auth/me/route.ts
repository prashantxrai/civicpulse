import { NextRequest, NextResponse } from 'next/server';
import { extractBearerToken, sanitizeUser, verifyToken } from '@/lib/server/auth';
import { loadState } from '@/lib/server/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const token = extractBearerToken(req);
  const payload = token ? verifyToken(token) : null;
  if (!payload) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const state = await loadState();
  const user = state.users.find((u) => u.id === payload.sub);
  if (!user) {
    return NextResponse.json({ error: 'User not found' }, { status: 401 });
  }

  return NextResponse.json({ user: sanitizeUser(user) });
}
