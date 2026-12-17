import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { hashPassword, sanitizeUser, signToken } from '@/lib/server/auth';
import { loadState, saveState } from '@/lib/server/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const name = String(body.name || '').trim();
  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');
  // Public self-registration always creates citizen accounts; municipal roles are provisioned server-side.
  const role = 'citizen' as const;

  if (!name || !email || password.length < 6) {
    return NextResponse.json(
      { error: 'Name, valid email, and password (6+ chars) are required' },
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
    phone: body.phone ? String(body.phone) : null,
    department: body.department ? String(body.department) : null,
    ward_id: 'ward-01',
    civic_score: 50,
    password_hash: hashPassword(password),
  };

  state.users.push(newUser);
  await saveState(state);

  const token = signToken(newUser);
  return NextResponse.json({ token, user: sanitizeUser(newUser) }, { status: 201 });
}
