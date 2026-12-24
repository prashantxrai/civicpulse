import { NextRequest, NextResponse } from 'next/server';
import { analyzeReportImage, computeImageEmbedding, findDuplicates } from '@/lib/server/ai';
import { extractBearerToken, verifyTokenActive } from '@/lib/server/auth';
import { findNearestWard } from '@/lib/server/gis';
import { MAX_UPLOAD_BYTES, UploadValidationError, validateImageBuffer } from '@/lib/server/media';
import { checkRateLimitDistributed, getClientIp } from '@/lib/server/rateLimit';
import { loadState } from '@/lib/server/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function verifyTurnstileToken(token: string, ip: string): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (!secret) return true;
  if (!token) return false;
  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      signal: AbortSignal.timeout(4000),
      body: new URLSearchParams({ secret, response: token, remoteip: ip }),
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { success?: boolean };
    return Boolean(data.success);
  } catch {
    return false;
  }
}

export async function POST(req: NextRequest) {
  const token = extractBearerToken(req);
  const userPayload = token ? await verifyTokenActive(token) : null;
  const clientIp = getClientIp(req);

  const rl = await checkRateLimitDistributed({
    key: userPayload ? `analyze:usr:${userPayload.sub}` : `analyze:ip:${clientIp}`,
    limit: userPayload ? 30 : 12,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'AI analysis rate limit exceeded. Please wait a minute and retry.' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: 'Malformed multipart form payload' }, { status: 400 });
  }

  if (!userPayload && process.env.TURNSTILE_SECRET_KEY?.trim()) {
    const cfToken = String(form.get('cf-turnstile-response') || '').trim();
    const ok = await verifyTurnstileToken(cfToken, clientIp);
    if (!ok) {
      return NextResponse.json(
        { error: 'Bot verification challenge failed or missing.' },
        { status: 403 }
      );
    }
  }
  const photo = form.get('image') || form.get('photo');
  const title = String(form.get('title') || '').trim().slice(0, 160);
  const desc = String(form.get('description') || '').trim().slice(0, 1500);
  const description = `${title} ${desc}`.trim();
  const rawLat = Number(form.get('lat'));
  const rawLng = Number(form.get('lng'));
  const lat = Number.isFinite(rawLat) && rawLat >= -90 && rawLat <= 90 ? rawLat : 12.9784;
  const lng = Number.isFinite(rawLng) && rawLng >= -180 && rawLng <= 180 ? rawLng : 77.6408;

  let buffer: Buffer | null = null;
  let mimeType = 'image/jpeg';
  let filename = 'street.jpg';

  if (photo instanceof File && photo.size > 0) {
    if (photo.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: 'Image exceeds 4.2 MB limit. Please upload a smaller image.' },
        { status: 413 }
      );
    }
    buffer = Buffer.from(await photo.arrayBuffer());
    try {
      validateImageBuffer(buffer);
    } catch (err) {
      if (err instanceof UploadValidationError) {
        return NextResponse.json({ error: err.message }, { status: err.status });
      }
      throw err;
    }
    mimeType = photo.type || 'image/jpeg';
    filename = String(photo.name || 'street.jpg').slice(0, 100);
  }

  const state = await loadState();
  const analysis = await analyzeReportImage({ buffer, mimeType, filename, description });
  const embedding = computeImageEmbedding(buffer || Buffer.from(`${description}-${lat}-${lng}`));
  const duplicates = findDuplicates({
    lat,
    lng,
    category: analysis.category || 'pothole',
    embedding,
    reports: state.reports,
  });
  const ward = findNearestWard(lat, lng, state.wards);

  return NextResponse.json({
    analysis: { ...analysis, duplicates },
    duplicates,
    ward,
  });
}
