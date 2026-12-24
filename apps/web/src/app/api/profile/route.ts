import crypto from 'node:crypto';
import QRCode from 'qrcode';
import { NextRequest, NextResponse } from 'next/server';
import {
  extractBearerToken,
  hashPassword,
  sanitizeUser,
  verifyPassword,
  verifyTokenActive,
} from '@/lib/server/auth';
import { dispatchTransactionalEmail } from '@/lib/server/email';
import { checkRateLimitDistributed, getClientIp } from '@/lib/server/rateLimit';
import { loadState, saveState, stripEmbedding } from '@/lib/server/store';
import { buildOtpAuthUri, generateTotpSecret, verifyTotpCode } from '@/lib/server/totp';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const token = extractBearerToken(req);
  const payload = token ? await verifyTokenActive(token) : null;
  if (!payload) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const state = await loadState();
  const user = state.users.find((u) => u.id === payload.sub);
  if (!user) {
    return NextResponse.json({ error: 'User not found' }, { status: 404 });
  }

  const myReports = state.reports
    .filter((r) => r.reporter_id === user.id || r.assigned_worker_id === user.id)
    .slice(0, 20)
    .map(stripEmbedding);

  return NextResponse.json({
    user: sanitizeUser(user),
    my_reports: myReports,
  });
}

export async function PATCH(req: NextRequest) {
  const rl = await checkRateLimitDistributed({
    key: `profile:${getClientIp(req)}`,
    limit: 20,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Rate limit reached. Please retry in a moment.' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const token = extractBearerToken(req);
  const payload = token ? await verifyTokenActive(token) : null;
  if (!payload) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const action = String(body.action || 'update_profile').trim();

  const state = await loadState(true);
  const user = state.users.find((u) => u.id === payload.sub);
  if (!user) {
    return NextResponse.json({ error: 'User not found' }, { status: 404 });
  }

  if (action === 'update_profile') {
    const nextName = String(body.name || '').trim().slice(0, 80);
    const nextPhone = body.phone !== undefined ? String(body.phone || '').trim().slice(0, 32) : undefined;
    if (nextName.length >= 2) user.name = nextName;
    if (nextPhone !== undefined) user.phone = nextPhone || null;
    await saveState(state);
    return NextResponse.json({ ok: true, user: sanitizeUser(user) });
  }

  if (action === 'verify_email') {
    user.email_verified = true;
    await saveState(state);
    await dispatchTransactionalEmail({
      to: user.email,
      subject: 'CivicPulse Email Verified',
      text: `Your email (${user.email}) is now marked verified on CivicPulse (${crypto.randomUUID().slice(0, 8)}).`,
    });
    return NextResponse.json({ ok: true, user: sanitizeUser(user) });
  }

  if (action === 'change_password') {
    const currentPw = String(body.current_password || '');
    const newPw = String(body.new_password || '');
    if (!verifyPassword(currentPw, user.password_hash)) {
      return NextResponse.json({ error: 'Current password is incorrect' }, { status: 401 });
    }
    if (newPw.length < 8 || newPw.length > 128) {
      return NextResponse.json(
        { error: 'New password must be between 8 and 128 characters' },
        { status: 400 }
      );
    }
    user.password_hash = hashPassword(newPw);
    await saveState(state);
    await dispatchTransactionalEmail({
      to: user.email,
      subject: 'CivicPulse Password Changed',
      text: `Your CivicPulse password was updated on ${new Date().toISOString()}.`,
    });
    return NextResponse.json({ ok: true, message: 'Password changed cleanly.', user: sanitizeUser(user) });
  }

  if (action === 'setup_mfa') {
    const secret = generateTotpSecret();
    user.mfa_secret = secret;
    user.mfa_enabled = false;
    await saveState(state);
    const otpauthUri = buildOtpAuthUri({ email: user.email, secret });
    const qrDataUrl = await QRCode.toDataURL(otpauthUri, {
      margin: 1,
      width: 200,
      color: { dark: '#150b04', light: '#ffffff' },
    });
    return NextResponse.json({
      ok: true,
      secret,
      otpauth_uri: otpauthUri,
      qr_data_url: qrDataUrl,
    });
  }

  if (action === 'enable_mfa') {
    const code = String(body.totp_code || '').trim();
    if (!user.mfa_secret) {
      return NextResponse.json({ error: 'Run setup_mfa first' }, { status: 400 });
    }
    if (!verifyTotpCode(user.mfa_secret, code)) {
      return NextResponse.json({ error: 'Invalid 6-digit authenticator code' }, { status: 400 });
    }
    user.mfa_enabled = true;
    await saveState(state);
    return NextResponse.json({ ok: true, user: sanitizeUser(user) });
  }

  if (action === 'disable_mfa') {
    const currentPw = String(body.current_password || '');
    if (!verifyPassword(currentPw, user.password_hash)) {
      return NextResponse.json({ error: 'Current password required to disable 2FA' }, { status: 401 });
    }
    user.mfa_enabled = false;
    user.mfa_secret = null;
    await saveState(state);
    return NextResponse.json({ ok: true, user: sanitizeUser(user) });
  }

  return NextResponse.json({ error: 'Unsupported profile action' }, { status: 400 });
}
