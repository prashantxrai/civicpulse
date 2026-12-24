import crypto from 'node:crypto';
import type { NextRequest, NextResponse } from 'next/server';
import type { User, UserRole } from '@/lib/api';
import { isPostgresConfigured, isTokenRevokedPg, revokeTokenPg } from './pgStore';

export const SESSION_COOKIE_NAME = 'civicpulse_session';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 14;

const EPHEMERAL_DEV_SECRET = crypto.randomBytes(32).toString('hex');

export function getJwtSecret(): string {
  const configured = process.env.JWT_SECRET?.trim();
  if (configured) return configured;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET must be set in production environment');
  }
  return EPHEMERAL_DEV_SECRET;
}

export interface StoredUser extends User {
  password_hash: string;
  mfa_secret?: string | null;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const stored = Buffer.from(keyHex, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(input: string): string {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const pad = padded.length % 4 === 0 ? '' : '='.repeat(4 - (padded.length % 4));
  return Buffer.from(padded + pad, 'base64').toString('utf8');
}

export interface TokenPayload {
  sub: string;
  role: UserRole;
  email: string;
  jti?: string;
  exp: number;
}

const revokedJtiMemory = new Map<string, number>();

export function signToken(user: Pick<User, 'id' | 'role' | 'email'>): string {
  const secret = getJwtSecret();
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload: TokenPayload = {
    sub: user.id,
    role: user.role,
    email: user.email,
    jti: crypto.randomUUID(),
    exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 14,
  };
  const body = base64UrlEncode(JSON.stringify(payload));
  const sig = base64UrlEncode(
    crypto.createHmac('sha256', secret).update(`${header}.${body}`).digest()
  );
  return `${header}.${body}.${sig}`;
}

export function isJtiRevokedInMemory(jti: string): boolean {
  const expMs = revokedJtiMemory.get(jti);
  if (!expMs) return false;
  if (expMs < Date.now()) {
    revokedJtiMemory.delete(jti);
    return false;
  }
  return true;
}

export async function revokeJwtToken(token: string | null): Promise<void> {
  if (!token) return;
  const payload = verifyToken(token);
  if (!payload?.jti) return;
  const expMs = payload.exp * 1000;
  revokedJtiMemory.set(payload.jti, expMs);
  if (revokedJtiMemory.size > 4000) {
    const now = Date.now();
    for (const [k, v] of revokedJtiMemory.entries()) {
      if (v < now) revokedJtiMemory.delete(k);
    }
  }
  if (isPostgresConfigured()) {
    await revokeTokenPg(payload.jti, expMs);
  }
}

export async function verifyTokenActive(token: string): Promise<TokenPayload | null> {
  const payload = verifyToken(token);
  if (!payload) return null;
  if (payload.jti) {
    if (isJtiRevokedInMemory(payload.jti)) return null;
    if (isPostgresConfigured() && (await isTokenRevokedPg(payload.jti))) {
      revokedJtiMemory.set(payload.jti, payload.exp * 1000);
      return null;
    }
  }
  return payload;
}

export function verifyToken(token: string): TokenPayload | null {
  try {
    const secret = getJwtSecret();
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, body, sig] = parts;
    const parsedHeader = JSON.parse(base64UrlDecode(header)) as { alg?: string; typ?: string };
    if (parsedHeader.alg !== 'HS256') return null;

    const expected = base64UrlEncode(
      crypto.createHmac('sha256', secret).update(`${header}.${body}`).digest()
    );
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    const payload = JSON.parse(base64UrlDecode(body)) as Partial<TokenPayload>;
    const validRoles: UserRole[] = ['citizen', 'authority', 'field_worker'];
    if (
      typeof payload.sub !== 'string' ||
      !payload.sub ||
      typeof payload.exp !== 'number' ||
      !Number.isFinite(payload.exp) ||
      payload.exp <= Math.floor(Date.now() / 1000) ||
      !payload.role ||
      !validRoles.includes(payload.role)
    ) {
      return null;
    }
    return payload as TokenPayload;
  } catch {
    return null;
  }
}

export function extractBearerToken(req: NextRequest): string | null {
  const auth = req.headers.get('authorization');
  if (auth && auth.startsWith('Bearer ')) {
    const token = auth.slice(7).trim();
    return token || null;
  }
  const cookieToken = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  return cookieToken ? cookieToken.trim() : null;
}

/**
 * Only for Server-Sent Events (EventSource uses cookies automatically or optional ?token= for external clients).
 */
export function extractStreamToken(req: NextRequest): string | null {
  const headerOrCookie = extractBearerToken(req);
  if (headerOrCookie) return headerOrCookie;
  const queryToken = req.nextUrl.searchParams.get('token');
  return queryToken ? queryToken.trim() : null;
}

export function attachSessionCookie(res: NextResponse, token: string): NextResponse {
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  });
  return res;
}

export function clearSessionCookie(res: NextResponse): NextResponse {
  res.cookies.set(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
  return res;
}

export function sanitizeUser(user: StoredUser): User {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    phone: user.phone ?? null,
    department: user.department ?? null,
    ward_id: user.ward_id ?? null,
    civic_score: user.civic_score,
    email_verified: Boolean(user.email_verified),
    mfa_enabled: Boolean(user.mfa_enabled),
  };
}
