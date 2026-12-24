import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { hashPassword } from '@/lib/server/auth';
import { dispatchTransactionalEmail } from '@/lib/server/email';
import { consumePasswordResetPg, createPasswordResetPg, isPostgresConfigured } from '@/lib/server/pgStore';
import { checkRateLimitDistributed, getClientIp } from '@/lib/server/rateLimit';
import { loadState, saveState } from '@/lib/server/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const memoryResets = new Map<string, { userId: string; expiresAt: number }>();

export async function POST(req: NextRequest) {
  const rl = await checkRateLimitDistributed({
    key: `pwreset:${getClientIp(req)}`,
    limit: 8,
    windowMs: 600_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many password reset attempts. Please try again later.' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const body = await req.json().catch(() => ({}));
  const action = String(body.action || 'request').trim();

  if (action === 'confirm') {
    const rawToken = String(body.token || '').trim();
    const newPassword = String(body.new_password || '');
    if (rawToken.length < 16 || newPassword.length < 8 || newPassword.length > 128) {
      return NextResponse.json(
        { error: 'Valid reset token and new password (8–128 chars) are required.' },
        { status: 400 }
      );
    }

    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    let userId: string | null = null;
    if (isPostgresConfigured()) {
      userId = await consumePasswordResetPg(tokenHash);
    } else {
      const mem = memoryResets.get(tokenHash);
      if (mem && mem.expiresAt >= Date.now()) {
        userId = mem.userId;
        memoryResets.delete(tokenHash);
      }
    }

    if (!userId) {
      return NextResponse.json({ error: 'Invalid or expired password reset token.' }, { status: 400 });
    }

    const state = await loadState(true);
    const user = state.users.find((u) => u.id === userId);
    if (!user) {
      return NextResponse.json({ error: 'Account not found' }, { status: 404 });
    }
    user.password_hash = hashPassword(newPassword);
    await saveState(state);

    return NextResponse.json({ ok: true, message: 'Password updated cleanly. You may now sign in.' });
  }

  const email = String(body.email || '').trim().toLowerCase().slice(0, 120);
  if (!email) {
    return NextResponse.json({ error: 'Account email is required' }, { status: 400 });
  }

  const state = await loadState();
  const user = state.users.find((u) => u.email.toLowerCase() === email);
  let deliveryProvider = 'postgres-outbox';

  if (user) {
    const rawToken = crypto.randomBytes(24).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const expiresAt = Date.now() + 15 * 60_000;

    if (isPostgresConfigured()) {
      await createPasswordResetPg(tokenHash, user.id, expiresAt);
    } else {
      memoryResets.set(tokenHash, { userId: user.id, expiresAt });
    }

    const mail = await dispatchTransactionalEmail({
      to: user.email,
      subject: 'CivicPulse Password Reset Request',
      text: `Hello ${user.name},\n\nUse this single-use token within 15 minutes to reset your CivicPulse password:\n\n${rawToken}\n\nIf you did not request this change, you can safely ignore this message.`,
    });
    deliveryProvider = mail.provider;
  }

  // Always return a uniform response to prevent account email enumeration
  return NextResponse.json({
    ok: true,
    delivery_channel: deliveryProvider,
    message:
      'If an account exists for that email address, reset instructions have been queued for delivery.',
  });
}
