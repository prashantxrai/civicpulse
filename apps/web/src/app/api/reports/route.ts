import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { analyzeReportImage, computeImageEmbedding, findDuplicates } from '@/lib/server/ai';
import { extractBearerToken, verifyToken } from '@/lib/server/auth';
import { findNearestWard } from '@/lib/server/gis';
import { saveUploadedPhoto, UploadValidationError } from '@/lib/server/media';
import { checkRateLimit, getClientIp } from '@/lib/server/rateLimit';
import { loadState, pushNotification, saveState, stripEmbedding } from '@/lib/server/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const state = await loadState();
  const { searchParams } = req.nextUrl;
  const category = searchParams.get('category');
  const severity = searchParams.get('severity');
  const status = searchParams.get('status');
  const wardId = searchParams.get('ward_id');
  const search = (searchParams.get('search') || '').trim().toLowerCase();

  let list = state.reports.map(stripEmbedding);

  if (category && category !== 'all') list = list.filter((r) => r.category === category);
  if (severity && severity !== 'all') list = list.filter((r) => r.severity === severity);
  if (status && status !== 'all') list = list.filter((r) => r.status === status);
  if (wardId && wardId !== 'all') list = list.filter((r) => r.ward_id === wardId);
  if (search) {
    list = list.filter(
      (r) =>
        r.title.toLowerCase().includes(search) ||
        r.description.toLowerCase().includes(search) ||
        r.ticket_code.toLowerCase().includes(search) ||
        r.ward_name.toLowerCase().includes(search) ||
        r.address.toLowerCase().includes(search)
    );
  }

  list.sort((a, b) => b.urgency_score - a.urgency_score);
  return NextResponse.json({ reports: list });
}

export async function POST(req: NextRequest) {
  const rl = checkRateLimit({
    key: `create-report:${getClientIp(req)}`,
    limit: 12,
    windowMs: 600_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Submission rate limit reached. Please wait a few minutes before submitting again.' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const token = extractBearerToken(req);
  const payload = token ? verifyToken(token) : null;
  if (!payload) {
    return NextResponse.json({ error: 'Please sign in to submit a civic report' }, { status: 401 });
  }

  const state = await loadState(true);
  const user = state.users.find((u) => u.id === payload.sub);
  if (!user) {
    return NextResponse.json({ error: 'User not found' }, { status: 401 });
  }

  const form = await req.formData();
  const photo = form.get('image') || form.get('photo');
  const titleInput = String(form.get('title') || '').trim().slice(0, 160);
  const description = String(form.get('description') || '').trim().slice(0, 1500);
  const categoryInput = String(form.get('category') || '').trim().slice(0, 48);
  const severityInput = String(form.get('severity') || '').trim().slice(0, 16);
  const address = String(form.get('address') || 'Bengaluru Street Corridor').trim().slice(0, 200);
  const rawLat = Number(form.get('lat'));
  const rawLng = Number(form.get('lng'));
  const lat = Number.isFinite(rawLat) && rawLat >= -90 && rawLat <= 90 ? rawLat : 12.9784;
  const lng = Number.isFinite(rawLng) && rawLng >= -180 && rawLng <= 180 ? rawLng : 77.6408;

  let imageUrl: string | null = '/uploads/seed/pothole_before.png';
  let buffer: Buffer | null = null;
  let mimeType = 'image/jpeg';
  let filename = 'upload.jpg';

  if (photo instanceof File && photo.size > 0) {
    buffer = Buffer.from(await photo.arrayBuffer());
    mimeType = photo.type || 'image/jpeg';
    filename = photo.name || 'upload.jpg';
    try {
      imageUrl = await saveUploadedPhoto(photo, 'report', buffer);
    } catch (err) {
      if (err instanceof UploadValidationError) {
        return NextResponse.json({ error: err.message }, { status: err.status });
      }
      throw err;
    }
  }

  const analysis = await analyzeReportImage({
    buffer,
    mimeType,
    filename,
    description: `${titleInput} ${description}`,
  });

  const embedding = computeImageEmbedding(buffer || Buffer.from(`${titleInput}-${description}-${lat}-${lng}`));
  const category = categoryInput || analysis.category || 'pothole';
  const severity = (['low', 'medium', 'high', 'critical'].includes(severityInput)
    ? severityInput
    : analysis.severity || 'high') as 'low' | 'medium' | 'high' | 'critical';

  const duplicates = findDuplicates({
    lat,
    lng,
    category,
    embedding,
    reports: state.reports,
  });

  const ward = findNearestWard(lat, lng, state.wards);
  const ticketNum = state.nextTicketNum++;
  const id = `rep-${ticketNum}`;
  const ticketCode = `CP-2026-${ticketNum}`;
  const now = new Date().toISOString();
  const slaHours = analysis.recommended_sla_hours || 24;
  const slaDeadline = new Date(Date.now() + slaHours * 3600 * 1000).toISOString();

  const newReport = {
    id,
    ticket_code: ticketCode,
    title: titleInput || analysis.suggested_title || 'Civic issue reported',
    description: description || analysis.summary || 'Reported via CivicPulse Citizen Reporter.',
    category,
    severity,
    urgency_score: analysis.urgency_score ?? 80,
    is_urgent: severity === 'critical' || (analysis.urgency_score ?? 80) >= 85,
    status: 'triaged' as const,
    department: analysis.department || 'Municipal Operations',
    ward_id: ward.id,
    ward_name: ward.name,
    ward_zone: ward.zone,
    address,
    lat,
    lng,
    image_url: imageUrl,
    after_image_url: null,
    ai_analysis: { ...analysis, duplicates },
    verification_analysis: null,
    reporter_id: user.id,
    reporter_name: user.name,
    assigned_worker_id: null,
    assigned_worker_name: null,
    upvotes: 1,
    sla_deadline: slaDeadline,
    resolved_at: null,
    citizen_verified: null,
    citizen_feedback: null,
    created_at: now,
    updated_at: now,
    embedding,
  };

  state.reports.unshift(newReport);
  if (state.reports.length > 120) {
    // Preserve core seeded reports when pruning old overflow entries
    const keepSeed = state.reports.filter((r) => /^rep-10(0[1-9]|1[0-4])$/.test(r.id));
    const live = state.reports.filter((r) => !/^rep-10(0[1-9]|1[0-4])$/.test(r.id)).slice(0, 100);
    state.reports = [...live, ...keepSeed];
  }
  state.events = state.events.slice(0, 400);
  user.civic_score += 25;
  state.events.unshift({
    id: `evt-${crypto.randomUUID().slice(0, 8)}`,
    report_id: id,
    actor_id: user.id,
    actor_name: user.name,
    actor_role: user.role,
    event_type: 'created',
    message: `Submitted ${ticketCode} in ${ward.name} (${analysis.engine}, urgency ${newReport.urgency_score}/100).`,
    created_at: now,
  });

  // Notify municipal authorities
  for (const authUser of state.users.filter((u) => u.role === 'authority')) {
    await pushNotification(state, {
      user_id: authUser.id,
      report_id: id,
      title: `New ${severity.toUpperCase()} Report · ${ward.name}`,
      body: `${ticketCode}: ${newReport.title} (AI urgency ${newReport.urgency_score}/100)`,
    });
  }

  await saveState(state);
  return NextResponse.json({ report: stripEmbedding(newReport), duplicates }, { status: 201 });
}
