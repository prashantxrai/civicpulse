import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import { verifyResolutionImages } from '@/lib/server/ai';
import { extractBearerToken, verifyTokenActive } from '@/lib/server/auth';
import { inspectPhotoForensics } from '@/lib/server/forensics';
import { readMediaFromPostgres } from '@/lib/server/pgStore';
import {
  MAX_UPLOAD_BYTES,
  saveUploadedPhoto,
  UploadValidationError,
  validateImageBuffer,
} from '@/lib/server/media';
import { checkRateLimitDistributed, getClientIp } from '@/lib/server/rateLimit';
import { loadState, pushNotification, saveState, stripEmbedding } from '@/lib/server/store';
import { sendWhatsAppStatusPush } from '@/lib/server/whatsapp';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ALLOWED_BEFORE_IMAGE_HOSTS = ['.public.blob.vercel-storage.com'];

async function loadBeforeImageBuffer(imageUrl: string | null): Promise<Buffer | null> {
  if (!imageUrl) return null;
  try {
    if (imageUrl.startsWith('/api/media/')) {
      const mediaId = imageUrl.slice('/api/media/'.length).trim();
      const rec = await readMediaFromPostgres(mediaId);
      return rec?.data ?? null;
    }
    if (imageUrl.startsWith('https://')) {
      const parsed = new URL(imageUrl);
      const host = parsed.hostname.toLowerCase();
      if (!ALLOWED_BEFORE_IMAGE_HOSTS.some((suffix) => host.endsWith(suffix))) {
        return null;
      }
      const res = await fetch(parsed.toString(), { signal: AbortSignal.timeout(8000) });
      if (!res.ok) return null;
      const contentLen = Number(res.headers.get('content-length') || 0);
      if (contentLen > MAX_UPLOAD_BYTES * 2) return null;
      const buf = Buffer.from(await res.arrayBuffer());
      return buf.length <= MAX_UPLOAD_BYTES * 2 ? buf : null;
    }
    if (!imageUrl.startsWith('/uploads/')) return null;
    const uploadsRoot = path.resolve(process.cwd(), 'public', 'uploads');
    const localPath = path.resolve(process.cwd(), 'public', imageUrl.replace(/^\/+/, ''));
    if (!localPath.startsWith(uploadsRoot + path.sep)) return null;
    return await fs.readFile(localPath);
  } catch {
    return null;
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const rl = await checkRateLimitDistributed({
    key: `resolve:${getClientIp(req)}`,
    limit: 15,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many resolution uploads. Please wait a minute and retry.' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const token = extractBearerToken(req);
  const payload = token ? await verifyTokenActive(token) : null;
  if (!payload || (payload.role !== 'field_worker' && payload.role !== 'authority')) {
    return NextResponse.json({ error: 'Field or authority access required' }, { status: 403 });
  }

  const { id } = await context.params;
  const state = await loadState(true);
  const report = state.reports.find((r) => r.id === id);
  const actor = state.users.find((u) => u.id === payload.sub);
  if (!report) return NextResponse.json({ error: 'Report not found' }, { status: 404 });
  if (report.status === 'verified_resolved') {
    return NextResponse.json({ error: 'Verified closed tickets cannot be overwritten' }, { status: 409 });
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: 'Malformed multipart form payload' }, { status: 400 });
  }
  const photo = form.get('after_image') || form.get('photo') || form.get('image');
  const notes = String(form.get('note') || form.get('notes') || '').trim().slice(0, 500);
  const captureMode = String(form.get('capture_mode') || '').trim().toLowerCase();

  if (!(photo instanceof File) || photo.size === 0) {
    return NextResponse.json({ error: 'An after-repair proof photograph is required' }, { status: 400 });
  }
  if (photo.size > MAX_UPLOAD_BYTES) {
    return NextResponse.json(
      { error: 'Image exceeds 4.2 MB limit. Please upload a smaller image.' },
      { status: 413 }
    );
  }

  const afterBuffer = Buffer.from(await photo.arrayBuffer());
  try {
    validateImageBuffer(afterBuffer);
  } catch (err) {
    if (err instanceof UploadValidationError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    throw err;
  }
  const beforeBuffer = await loadBeforeImageBuffer(report.image_url);
  const afterUrl = await saveUploadedPhoto(photo, 'after', afterBuffer);

  const verification = await verifyResolutionImages({
    beforeBuffer,
    afterBuffer,
    afterMimeType: photo.type || 'image/jpeg',
    category: report.category,
  });
  const afterForensics = inspectPhotoForensics({
    buffer: afterBuffer,
    captureChannel: captureMode === 'camera' ? 'live_camera' : 'file_upload',
    existingReports: state.reports,
    excludeReportId: report.id,
  });

  const now = new Date().toISOString();
  report.after_image_url = afterUrl;
  report.verification_analysis = verification;
  report.after_photo_forensics = afterForensics;
  report.status = 'resolved_pending_verification';
  report.resolved_at = now;
  report.updated_at = now;

  state.events.unshift({
    id: `evt-${crypto.randomUUID().slice(0, 8)}`,
    report_id: report.id,
    actor_id: actor?.id || payload.sub,
    actor_name: actor?.name || 'Field Engineer',
    actor_role: payload.role,
    event_type: 'resolved',
    message: `Uploaded after-repair proof (${verification.verification_score}/100 AI score).${notes ? ` Notes: ${notes}` : ''}`,
    created_at: now,
  });

  await pushNotification(state, {
    user_id: report.reporter_id,
    report_id: report.id,
    title: `Verify Fix · ${report.ticket_code}`,
    body: `Field crew uploaded after-repair proof (${verification.verification_score}/100). Confirm or reopen now.`,
  });

  const reporter = state.users.find((u) => u.id === report.reporter_id);
  void sendWhatsAppStatusPush({
    toPhone: reporter?.phone,
    ticketCode: report.ticket_code,
    title: report.title,
    status: report.status,
    reportUrl: `https://civicpulse-virid-six.vercel.app/reports/${report.id}`,
  });

  await saveState(state);
  return NextResponse.json({
    report: stripEmbedding(report),
    verification,
    after_photo_forensics: afterForensics,
  });
}
