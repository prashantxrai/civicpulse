import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { CITIES } from '@/lib/cities';
import { analyzeReportImage, computeImageEmbedding, findDuplicates } from '@/lib/server/ai';
import { findNearestWard, haversineMeters } from '@/lib/server/gis';
import { checkRateLimitDistributed, getClientIp } from '@/lib/server/rateLimit';
import { loadState, pushNotification, saveState } from '@/lib/server/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function timingSafeEqualStr(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function verifyMetaSignature(rawBody: string, headerValue: string | null, appSecret: string): boolean {
  if (!headerValue || !headerValue.startsWith('sha256=')) return false;
  const expected = `sha256=${crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex')}`;
  return timingSafeEqualStr(headerValue, expected);
}

function inferCityFromMessage(text: string): { lat: number; lng: number } {
  const lower = text.toLowerCase();
  if (lower.includes('pune') || lower.includes('kothrud') || lower.includes('koregaon') || lower.includes('viman')) {
    return { lat: CITIES[1].center[0], lng: CITIES[1].center[1] };
  }
  if (lower.includes('indore') || lower.includes('vijay nagar') || lower.includes('rajwada') || lower.includes('bhawarkua')) {
    return { lat: CITIES[2].center[0], lng: CITIES[2].center[1] };
  }
  return { lat: 12.9784, lng: 77.6408 };
}

/**
 * Meta WhatsApp Cloud API verification challenge (GET) + readiness probe.
 */
export async function GET(req: NextRequest) {
  const mode = req.nextUrl.searchParams.get('hub.mode');
  const token = req.nextUrl.searchParams.get('hub.verify_token');
  const challenge = req.nextUrl.searchParams.get('hub.challenge');
  const expectedToken = process.env.WHATSAPP_VERIFY_TOKEN;

  if (mode === 'subscribe') {
    if (!expectedToken) {
      return NextResponse.json(
        { error: 'Webhook verification is not configured on this deployment.' },
        { status: 503 }
      );
    }
    if (token && challenge && timingSafeEqualStr(token, expectedToken)) {
      return new NextResponse(challenge, {
        status: 200,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      });
    }
    return NextResponse.json({ error: 'Invalid webhook verify token.' }, { status: 403 });
  }

  return NextResponse.json({
    status: 'ready',
    webhook: 'meta_whatsapp_cloud_api_v21',
    verify_token_configured: Boolean(expectedToken),
    app_secret_configured: Boolean(process.env.WHATSAPP_APP_SECRET),
    supported_types: ['text', 'location', 'image'],
  });
}

interface IncomingWhatsAppBody {
  from?: string;
  text?: string | { body?: string };
  lat?: number;
  lng?: number;
  entry?: Array<{
    changes?: Array<{
      value?: {
        messages?: Array<{
          from?: string;
          type?: string;
          text?: { body?: string };
          image?: { caption?: string };
          location?: { latitude?: number; longitude?: number; address?: string; name?: string };
        }>;
      };
    }>;
  }>;
}

/**
 * Handles inbound WhatsApp Cloud API messages.
 * Persists new citizen tickets automatically when Meta HMAC signature is configured & verified;
 * otherwise runs live AI triage & spatial matching in sandbox preview mode to block unauthenticated writes.
 */
export async function POST(req: NextRequest) {
  const rl = await checkRateLimitDistributed({
    key: `whatsapp-webhook:${getClientIp(req)}`,
    limit: 30,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Rate limit exceeded.' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const rawBody = await req.text();
  if (rawBody.length > 262_144) {
    return NextResponse.json({ error: 'Payload too large.' }, { status: 413 });
  }

  const appSecret = process.env.WHATSAPP_APP_SECRET;
  const sigHeader = req.headers.get('x-hub-signature-256');
  const signatureVerified = appSecret ? verifyMetaSignature(rawBody, sigHeader, appSecret) : false;

  if (appSecret && !signatureVerified) {
    return NextResponse.json({ error: 'Invalid X-Hub-Signature-256.' }, { status: 401 });
  }

  let body: IncomingWhatsAppBody;
  try {
    body = JSON.parse(rawBody) as IncomingWhatsAppBody;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const msg = body.entry?.[0]?.changes?.[0]?.value?.messages?.[0];
  const rawText =
    msg?.text?.body ||
    msg?.image?.caption ||
    msg?.location?.address ||
    msg?.location?.name ||
    (typeof body.text === 'string' ? body.text : body.text?.body) ||
    '';

  const messageText = rawText.trim().slice(0, 600);
  if (!messageText && msg?.location?.latitude == null && body.lat == null) {
    return NextResponse.json({
      ignored: true,
      reason: 'No text or GPS location in webhook payload.',
    });
  }

  const fallbackCoords = inferCityFromMessage(messageText);
  const lat = Number(msg?.location?.latitude ?? body.lat ?? fallbackCoords.lat);
  const lng = Number(msg?.location?.longitude ?? body.lng ?? fallbackCoords.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return NextResponse.json({ error: 'Invalid GPS coordinates.' }, { status: 400 });
  }

  const state = await loadState();
  const ward = findNearestWard(lat, lng, state.wards);
  const analysis = await analyzeReportImage({
    buffer: null,
    mimeType: 'text/plain',
    filename: 'whatsapp-message.txt',
    description: messageText || 'WhatsApp civic hazard submission',
  });

  const resolvedCategory = analysis.category || 'pothole';
  const resolvedCategoryLabel = analysis.category_label || 'Civic Hazard';
  const resolvedSeverity = analysis.severity || 'high';
  const resolvedDepartment = analysis.department || 'Municipal Operations';
  const baseUrgency = analysis.urgency_score ?? 80;

  const embedding = computeImageEmbedding(Buffer.from(`${messageText}-${lat}-${lng}`));
  const duplicates = findDuplicates({
    lat,
    lng,
    category: resolvedCategory,
    embedding,
    reports: state.reports,
  });

  const warrantyParent = state.reports.find((r) => {
    if (r.status !== 'verified_resolved' || r.category !== resolvedCategory) return false;
    if (!r.warranty_expires_at || Date.parse(r.warranty_expires_at) <= Date.now()) return false;
    return haversineMeters(lat, lng, r.lat, r.lng) <= 45;
  });

  const urgency = warrantyParent
    ? Math.min(98, Number((baseUrgency + 8).toFixed(1)))
    : baseUrgency;

  const senderRaw = msg?.from || body.from || 'whatsapp-citizen';
  const senderLabel = `WhatsApp (${senderRaw.slice(-4).padStart(4, '*')})`;

  let createdTicketCode = `CP-WA-${state.nextTicketNum}`;
  let persisted = false;

  if (signatureVerified) {
    const ticketNum = state.nextTicketNum++;
    createdTicketCode = `CP-2026-${ticketNum}`;
    const id = `rep-${ticketNum}`;
    const now = new Date().toISOString();
    const slaDeadline = new Date(
      Date.now() + (analysis.recommended_sla_hours || 24) * 3600 * 1000
    ).toISOString();

    state.reports.unshift({
      id,
      ticket_code: createdTicketCode,
      city: ward.city || 'Bengaluru',
      title: analysis.suggested_title || messageText.slice(0, 90) || 'WhatsApp Hazard Report',
      description: messageText || analysis.summary || 'Submitted via WhatsApp Cloud API webhook.',
      category: resolvedCategory,
      severity: resolvedSeverity,
      urgency_score: urgency,
      is_urgent: Boolean(analysis.is_urgent) || Boolean(warrantyParent),
      status: 'triaged',
      department: resolvedDepartment,
      ward_id: ward.id,
      ward_name: ward.name,
      ward_zone: ward.zone,
      address: `${ward.name}, ${ward.city || 'Bengaluru'} (via WhatsApp Pin)`,
      lat,
      lng,
      image_url: '/uploads/seed/pothole_before.png',
      after_image_url: null,
      ai_analysis: { ...analysis, duplicates },
      verification_analysis: null,
      reporter_id: 'usr-citizen-1',
      reporter_name: senderLabel,
      assigned_worker_id: null,
      assigned_worker_name: null,
      upvotes: 1,
      contractor_name: warrantyParent?.contractor_name,
      repair_cost_inr: warrantyParent?.repair_cost_inr ?? 35000,
      warranty_days: warrantyParent?.warranty_days,
      warranty_breach: Boolean(warrantyParent),
      warranty_parent_code: warrantyParent?.ticket_code,
      sla_deadline: slaDeadline,
      resolved_at: null,
      citizen_verified: null,
      citizen_feedback: null,
      created_at: now,
      updated_at: now,
      embedding,
    });

    for (const authUser of state.users.filter((u) => u.role === 'authority')) {
      await pushNotification(state, {
        user_id: authUser.id,
        report_id: id,
        title: `WhatsApp Intake · ${ward.name}`,
        body: `${createdTicketCode}: ${resolvedCategoryLabel} (Urgency ${urgency}/100)`,
      });
    }
    await saveState(state);
    persisted = true;
  }

  const replyText = [
    `CivicPulse Auto-Triage (${createdTicketCode})`,
    `Issue: ${resolvedCategoryLabel} · Severity: ${resolvedSeverity.toUpperCase()} (${urgency}/100)`,
    `Ward: ${ward.name}, ${ward.city || 'Bengaluru'} (${ward.code})`,
    `Routed to: ${resolvedDepartment} · SLA: ${analysis.recommended_sla_hours || 24}h`,
    duplicates.length > 0
      ? `Clustered with ${duplicates[0].ticket_code} (${Math.round(duplicates[0].distance_meters)}m away) to prevent duplicate truck dispatch.`
      : warrantyParent
        ? `Warranty Alert: Linked to under-warranty ticket ${warrantyParent.ticket_code}.`
        : 'Live GPS pin locked. Track repair & after-photo verification in the CivicPulse portal.',
  ].join('\n');

  return NextResponse.json(
    {
      ok: true,
      mode: persisted ? 'cloud_api_persisted' : 'sandbox_preview',
      ticket_code: createdTicketCode,
      ward: { id: ward.id, name: ward.name, code: ward.code, city: ward.city || 'Bengaluru' },
      triage: {
        category: resolvedCategory,
        category_label: resolvedCategoryLabel,
        severity: resolvedSeverity,
        urgency_score: urgency,
        department: resolvedDepartment,
        recommended_sla_hours: analysis.recommended_sla_hours || 24,
        duplicates_found: duplicates.length,
        warranty_breach: Boolean(warrantyParent),
      },
      reply_text: replyText,
    },
    { status: persisted ? 201 : 200 }
  );
}
