import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { analyzeReportImage, computeImageEmbedding, findDuplicates } from '@/lib/server/ai';
import { extractBearerToken, verifyTokenActive } from '@/lib/server/auth';
import { estimateReportBoq } from '@/lib/server/boq';
import { inspectPhotoForensics } from '@/lib/server/forensics';
import { cityNameFromParam, normalizeCityParam } from '@/lib/cities';
import { findNearestWard, haversineMeters } from '@/lib/server/gis';
import { saveUploadedPhoto, MAX_UPLOAD_BYTES, UploadValidationError } from '@/lib/server/media';
import { CATEGORY_LABELS } from '@/lib/api';
import { checkRateLimitDistributed, getClientIp } from '@/lib/server/rateLimit';
import { isPostgresConfigured } from '@/lib/server/pgStore';
import { loadState, pushNotification, saveState, stripEmbedding } from '@/lib/server/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const state = await loadState();
  const searchParams = req.nextUrl.searchParams;
  const cityParam = normalizeCityParam(searchParams.get('city'));
  const targetCity = cityNameFromParam(cityParam);
  const category = searchParams.get('category');
  const severity = searchParams.get('severity');
  const status = searchParams.get('status');
  const wardId = searchParams.get('ward_id');
  const search = (searchParams.get('search') || '').trim().toLowerCase();

  let list = state.reports.map(stripEmbedding);

  if (targetCity) {
    list = list.filter((r) => (r.city || 'Bengaluru').toLowerCase() === targetCity.toLowerCase());
  }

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
  const total = list.length;
  const rawLimit = searchParams.get('limit');
  const rawOffset = Number(searchParams.get('offset') || 0);
  const offset = Number.isFinite(rawOffset) && rawOffset > 0 ? Math.floor(rawOffset) : 0;

  let paged = list;
  let limit: number | null = null;
  if (rawLimit !== null && rawLimit !== '') {
    const parsedLimit = Number(rawLimit);
    if (Number.isFinite(parsedLimit) && parsedLimit > 0) {
      limit = Math.min(200, Math.floor(parsedLimit));
      paged = list.slice(offset, offset + limit);
    }
  } else if (offset > 0) {
    paged = list.slice(offset);
  }

  return NextResponse.json({
    reports: paged,
    pagination: {
      total,
      offset,
      limit,
      has_more: limit !== null ? offset + paged.length < total : false,
      next_offset: limit !== null && offset + paged.length < total ? offset + paged.length : null,
    },
  });
}

export async function POST(req: NextRequest) {
  const rl = await checkRateLimitDistributed({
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
  const payload = token ? await verifyTokenActive(token) : null;
  if (!payload) {
    return NextResponse.json({ error: 'Please sign in to submit a civic report' }, { status: 401 });
  }

  const state = await loadState(true);
  const user = state.users.find((u) => u.id === payload.sub);
  if (!user) {
    return NextResponse.json({ error: 'User not found' }, { status: 401 });
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: 'Malformed multipart form payload' }, { status: 400 });
  }
  const photo = form.get('image') || form.get('photo');
  const titleInput = String(form.get('title') || '').trim().slice(0, 160);
  const description = String(form.get('description') || '').trim().slice(0, 1500);
  const categoryInput = String(form.get('category') || '').trim().slice(0, 48);
  const severityInput = String(form.get('severity') || '').trim().slice(0, 16);
  const captureMode = String(form.get('capture_mode') || '').trim().toLowerCase();
  const intakeChannelInput = String(form.get('intake_channel') || '').trim().toLowerCase();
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
    if (photo.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: 'Image exceeds 4.2 MB limit. Please upload a smaller image.' },
        { status: 413 }
      );
    }
    buffer = Buffer.from(await photo.arrayBuffer());
    mimeType = photo.type || 'image/jpeg';
    filename = String(photo.name || 'upload.jpg').slice(0, 100);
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
  const category =
    categoryInput && Object.prototype.hasOwnProperty.call(CATEGORY_LABELS, categoryInput)
      ? categoryInput
      : analysis.category || 'pothole';
  // Only municipal authorities may override AI-computed severity
  const severity = (payload.role === 'authority' && ['low', 'medium', 'high', 'critical'].includes(severityInput)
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
  const nowMs = Date.now();
  const warrantyParent = state.reports.find((r) => {
    if (r.status !== 'verified_resolved' || r.category !== category) return false;
    if (!r.warranty_expires_at || Date.parse(r.warranty_expires_at) <= nowMs) return false;
    return haversineMeters(lat, lng, r.lat, r.lng) <= 45;
  });
  const baseUrgency = analysis.urgency_score ?? 80;
  const finalUrgency = warrantyParent
    ? Math.min(98, Number((baseUrgency + 8).toFixed(1)))
    : baseUrgency;

  const ticketNum = state.nextTicketNum++;
  const id = `rep-${ticketNum}`;
  const ticketCode = `CP-2026-${ticketNum}`;
  const now = new Date().toISOString();
  const slaHours = analysis.recommended_sla_hours || 24;
  const slaDeadline = new Date(Date.now() + slaHours * 3600 * 1000).toISOString();

  const boqEstimate = estimateReportBoq({
    category,
    severity,
    urgency_score: finalUrgency,
    title: titleInput || analysis.suggested_title,
    description: description || analysis.summary,
  });
  const photoForensics = inspectPhotoForensics({
    buffer,
    captureChannel: captureMode === 'camera' ? 'live_camera' : buffer ? 'file_upload' : 'seed_reference',
    existingReports: state.reports,
  });
  const intakeChannel = (
    ['voice', 'batch_scan'].includes(intakeChannelInput) ? intakeChannelInput : 'web'
  ) as 'web' | 'voice' | 'batch_scan';

  const newReport = {
    id,
    ticket_code: ticketCode,
    city: ward.city || 'Bengaluru',
    title: titleInput || analysis.suggested_title || 'Civic issue reported',
    description: description || analysis.summary || 'Reported via CivicPulse Citizen Reporter.',
    category,
    severity,
    urgency_score: finalUrgency,
    is_urgent: severity === 'critical' || finalUrgency >= 85 || Boolean(warrantyParent),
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
    contractor_name: warrantyParent?.contractor_name,
    repair_cost_inr: warrantyParent?.repair_cost_inr ?? boqEstimate.total_estimate_inr,
    warranty_days: warrantyParent?.warranty_days,
    warranty_breach: Boolean(warrantyParent),
    warranty_parent_code: warrantyParent?.ticket_code,
    boq_estimate: boqEstimate,
    photo_forensics: photoForensics,
    intake_channel: intakeChannel,
    sla_deadline: slaDeadline,
    resolved_at: null,
    citizen_verified: null,
    citizen_feedback: null,
    created_at: now,
    updated_at: now,
    embedding,
  };

  state.reports.unshift(newReport);
  if (!isPostgresConfigured() && state.reports.length > 120) {
    // Only cap size when using single-file fallback without Postgres
    const keepRegex = /^rep-(10(0[1-9]|1[0-4])|pnq-\d+|idr-\d+)$/;
    const keepSeed = state.reports.filter((r) => keepRegex.test(r.id));
    const live = state.reports.filter((r) => !keepRegex.test(r.id)).slice(0, 100);
    state.reports = [...live, ...keepSeed];
  }
  if (!isPostgresConfigured()) {
    state.events = state.events.slice(0, 400);
  }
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
    if (warrantyParent) {
      await pushNotification(state, {
        user_id: authUser.id,
        report_id: id,
        title: `Warranty Breach Alert · ${warrantyParent.contractor_name || ward.name}`,
        body: `${ticketCode} recurred within 45m of active warranty ticket ${warrantyParent.ticket_code}. Contractor payout frozen.`,
      });
    }
  }

  await saveState(state);
  return NextResponse.json({ report: stripEmbedding(newReport), duplicates }, { status: 201 });
}
