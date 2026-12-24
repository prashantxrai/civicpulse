import { NextRequest, NextResponse } from 'next/server';
import {
  clearSessionCookie,
  extractBearerToken,
  revokeJwtToken,
} from '@/lib/server/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const token = extractBearerToken(req);
  await revokeJwtToken(token);
  const res = NextResponse.json(
    { ok: true, revoked: Boolean(token) },
    { headers: { 'Cache-Control': 'no-store' } }
  );
  return clearSessionCookie(res);
}
