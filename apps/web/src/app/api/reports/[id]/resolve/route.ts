import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import { verifyResolutionImages } from '@/lib/server/ai';
import { extractBearerToken, verifyToken } from '@/lib/server/auth';
import {
  saveUploadedPhoto,
  UploadValidationError,
  validateImageBuffer,
} from '@/lib/server/media';
import { loadState, pushNotification, saveState, stripEmbedding } from '@/lib/server/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function loadBeforeImageBuffer(imageUrl: string | null): Promise<Buffer | null> {
  if (!imageUrl) return null;
  try {
    if (imageUrl.startsWith('http://') || imageUrl.startsWith('https://')) {
      const res = await fetch(imageUrl);
      if (res.ok) return Buffer.from(await res.arrayBuffer());
      return null;
    }
    const localPath = path.join(process.cwd(), 'public', imageUrl.replace(/^\//, ''));
    return await fs.readFile(localPath);
  } catch {
    return null;
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const token = extractBearerToken(req);
  const payload = token ? verifyToken(token) : null;
  if (!payload || (payload.role !== 'field_worker' && payload.role !== 'authority')) {
    return NextResponse.json({ error: 'Field or authority access required' }, { status: 403 });
  }

  const { id } = await context.params;
  const state = await loadState(true);
  const report = state.reports.find((r) => r.id === id);
  const actor = state.users.find((u) => u.id === payload.sub);
  if (!report) return NextResponse.json({ error: 'Report not found' }, { status: 404 });

  const form = await req.formData();
  const photo = form.get('after_image') || form.get('photo') || form.get('image');
  const notes = String(form.get('note') || form.get('notes') || '').trim();

  if (!(photo instanceof File) || photo.size === 0) {
    return NextResponse.json({ error: 'An after-repair proof photograph is required' }, { status: 400 });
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

  const now = new Date().toISOString();
  report.after_image_url = afterUrl;
  report.verification_analysis = verification;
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

  await saveState(state);
  return NextResponse.json({
    report: stripEmbedding(report),
    verification,
  });
}
