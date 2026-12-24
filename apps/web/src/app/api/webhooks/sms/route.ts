import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { CATEGORY_LABELS } from '@/lib/api';
import { computeImageEmbedding, findDuplicates } from '@/lib/server/ai';
import { extractBearerToken, verifyTokenActive } from '@/lib/server/auth';
import { estimateReportBoq } from '@/lib/server/boq';
import { findNearestWard } from '@/lib/server/gis';
import { checkRateLimit, getClientIp } from '@/lib/server/rateLimit';
import { loadState, saveState, stripEmbedding } from '@/lib/server/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SMS_SYNTAX_EXAMPLES = [
  { command: 'MANHOLE INDIRANAGAR CMH METRO', channel: 'SMS Shortcode 56161', city: 'Bengaluru' },
  { command: 'POTHOLE WHITEFIELD ITPL MAIN RD', channel: 'SMS Shortcode 56161', city: 'Bengaluru' },
  { command: 'WATER PUNE KOTHRUD PAUD RD', channel: 'Exotel Missed-Call + IVR SMS', city: 'Pune' },
  { command: 'GARBAGE INDORE VIJAY NAGAR', channel: 'SMS Shortcode 56161', city: 'Indore' },
];

function maskPhone(raw: string): string {
  const digits = raw.replace(/[^\d+]/g, '');
  if (digits.length < 7) return '+91-98XXX-XX100';
  return `${digits.slice(0, 6)}***${digits.slice(-2)}`;
}

function parseBasicSmsBody(text: string): {
  category: string;
  severity: 'medium' | 'high' | 'critical';
  urgency: number;
  lat: number;
  lng: number;
  locationLabel: string;
} {
  const upper = text.toUpperCase();
  let category = 'pothole';
  let severity: 'medium' | 'high' | 'critical' = 'high';
  let urgency = 81;

  if (upper.includes('MANHOLE') || upper.includes('CHAMBER')) {
    category = 'open_manhole';
    severity = 'critical';
    urgency = 95;
  } else if (upper.includes('WATER') || upper.includes('LEAK') || upper.includes('PIPE')) {
    category = 'water_leakage';
    severity = 'critical';
    urgency = 89;
  } else if (upper.includes('GARBAGE') || upper.includes('TRASH') || upper.includes('KACHRA')) {
    category = 'garbage_dump';
    severity = 'high';
    urgency = 77;
  } else if (upper.includes('DRAIN') || upper.includes('FLOOD') || upper.includes('NALA')) {
    category = 'drainage_blockage';
    severity = 'high';
    urgency = 83;
  } else if (upper.includes('LIGHT') || upper.includes('POLE')) {
    category = 'broken_streetlight';
    severity = 'medium';
    urgency = 66;
  }

  let lat = 12.9783;
  let lng = 77.6405;
  let locationLabel = 'Indiranagar Corridor, Bengaluru';

  if (upper.includes('WHITEFIELD') || upper.includes('ITPL')) {
    lat = 12.9699;
    lng = 77.7495;
    locationLabel = 'ITPL Main Road, Whitefield';
  } else if (upper.includes('KORAMANGALA')) {
    lat = 12.9354;
    lng = 77.6247;
    locationLabel = '80ft Road, Koramangala';
  } else if (upper.includes('HSR')) {
    lat = 12.9122;
    lng = 77.6447;
    locationLabel = '27th Main, HSR Layout';
  } else if (upper.includes('PUNE') || upper.includes('KOTHRUD') || upper.includes('PAUD')) {
    lat = 18.5076;
    lng = 73.8079;
    locationLabel = 'Paud Road, Kothrud, Pune';
  } else if (upper.includes('INDORE') || upper.includes('VIJAY')) {
    lat = 22.7531;
    lng = 75.8938;
    locationLabel = 'Vijay Nagar Square, Indore';
  }

  return { category, severity, urgency, lat, lng, locationLabel };
}

export async function GET() {
  return NextResponse.json({
    gateway: 'CivicPulse Basic-Phone SMS & Missed-Call Bridge (Exotel / Twilio Compatible)',
    shortcode: '56161',
    missed_call_did: '1800-120-2026',
    examples: SMS_SYNTAX_EXAMPLES,
  });
}

export async function POST(req: NextRequest) {
  const rl = checkRateLimit({
    key: `sms-webhook:${getClientIp(req)}`,
    limit: 30,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json({ error: 'SMS gateway rate limit reached' }, { status: 429 });
  }

  const contentType = req.headers.get('content-type') || '';
  let fromPhone = '+919845011223';
  let smsBody = 'POTHOLE INDIRANAGAR 100FT RD';
  let callType = 'sms';
  let commit = false;

  if (contentType.includes('application/x-www-form-urlencoded')) {
    const rawForm = await req.text();
    const params = new URLSearchParams(rawForm);
    fromPhone = params.get('From') || params.get('CallFrom') || fromPhone;
    smsBody = params.get('Body') || params.get('digits') || 'MISSED_CALL_CALLBACK';
    callType = params.get('CallType') || 'sms';
    commit = params.get('commit') === 'true';
  } else {
    try {
      const json = await req.json();
      fromPhone = String(json.from || json.From || fromPhone);
      smsBody = String(json.body || json.Body || smsBody);
      callType = String(json.channel || json.CallType || 'sms');
      commit = Boolean(json.commit);
    } catch {
      return NextResponse.json({ error: 'Malformed SMS webhook payload' }, { status: 400 });
    }
  }

  const cleanText = smsBody.trim().slice(0, 240);
  const maskedSender = maskPhone(fromPhone);
  const parsed = parseBasicSmsBody(cleanText);

  const configuredSecret = process.env.SMS_WEBHOOK_SECRET?.trim();
  const headerSecret = req.headers.get('x-sms-webhook-secret')?.trim();
  const validGatewaySecret = Boolean(configuredSecret && headerSecret && configuredSecret === headerSecret);

  const token = extractBearerToken(req);
  const authPayload = token ? await verifyTokenActive(token) : null;
  const shouldCommit = Boolean(commit && (validGatewaySecret || authPayload));

  const state = await loadState(shouldCommit);
  const ward = findNearestWard(parsed.lat, parsed.lng, state.wards);
  const label = CATEGORY_LABELS[parsed.category] || parsed.category;

  if (!shouldCommit) {
    const previewCode = `CP-SMS-${state.nextTicketNum}`;
    return NextResponse.json({
      mode: 'preview',
      channel: callType,
      sender_masked: maskedSender,
      parsed: {
        raw_sms: cleanText,
        category: parsed.category,
        category_label: label,
        severity: parsed.severity,
        ward_name: ward.name,
        ward_code: ward.code,
        city: ward.city,
        lat: parsed.lat,
        lng: parsed.lng,
      },
      sms_reply_preview: `[CivicPulse ${ward.city}] Registered ${label} in ${ward.name}. Ref: ${previewCode}. SLA: ${parsed.severity === 'critical' ? '12h' : '24h'}. Dial 1800-120-2026 for status.`,
    });
  }

  const boq = estimateReportBoq({
    category: parsed.category,
    severity: parsed.severity,
    urgency_score: parsed.urgency,
    description: cleanText,
  });
  const embedding = computeImageEmbedding(Buffer.from(`sms:${cleanText}`));
  const duplicates = findDuplicates({
    lat: parsed.lat,
    lng: parsed.lng,
    category: parsed.category,
    embedding,
    reports: state.reports,
  });

  const ticketNum = state.nextTicketNum++;
  const id = `rep-${ticketNum}`;
  const ticketCode = `CP-SMS-${ticketNum}`;
  const now = new Date().toISOString();
  const slaHours = parsed.severity === 'critical' ? 12 : 24;

  const newReport = {
    id,
    ticket_code: ticketCode,
    city: ward.city || 'Bengaluru',
    title: `SMS/Basic-Phone Report: ${label} near ${parsed.locationLabel}`,
    description: `Received via ${callType === 'missed_call' ? 'Toll-Free Missed-Call IVR' : '2G SMS Shortcode 56161'} from ${maskedSender}: "${cleanText}"`,
    category: parsed.category,
    severity: parsed.severity,
    urgency_score: parsed.urgency,
    is_urgent: parsed.severity === 'critical',
    status: 'triaged' as const,
    department: 'Municipal Rapid Response',
    ward_id: ward.id,
    ward_name: ward.name,
    ward_zone: ward.zone,
    address: parsed.locationLabel,
    lat: parsed.lat,
    lng: parsed.lng,
    image_url: '/uploads/seed/pothole_before.png',
    after_image_url: null,
    ai_analysis: {
      engine: 'civicpulse-sms-nlp-router-v1',
      category: parsed.category,
      category_label: label,
      confidence: 0.9,
      severity: parsed.severity,
      urgency_score: parsed.urgency,
      is_urgent: parsed.severity === 'critical',
      recommended_sla_hours: slaHours,
      duplicates,
    },
    verification_analysis: null,
    reporter_id: authPayload?.sub || 'usr-citizen-1',
    reporter_name: `SMS Citizen (${maskedSender})`,
    assigned_worker_id: null,
    assigned_worker_name: null,
    upvotes: 1,
    repair_cost_inr: boq.total_estimate_inr,
    boq_estimate: boq,
    intake_channel: 'sms_basic' as const,
    sla_deadline: new Date(Date.now() + slaHours * 3600 * 1000).toISOString(),
    resolved_at: null,
    citizen_verified: null,
    citizen_feedback: null,
    created_at: now,
    updated_at: now,
    embedding,
  };

  state.reports.unshift(newReport);
  state.events.unshift({
    id: `evt-${crypto.randomUUID().slice(0, 8)}`,
    report_id: id,
    actor_id: authPayload?.sub || null,
    actor_name: `SMS Gateway (${maskedSender})`,
    actor_role: 'citizen',
    event_type: 'sms_intake',
    message: `2G SMS/Missed-Call intake registered ${ticketCode} in ${ward.name}.`,
    created_at: now,
  });

  await saveState(state);
  const smsReply = `[CivicPulse ${ward.city}] Registered ${label} in ${ward.name}. Ticket: ${ticketCode}. SLA: ${slaHours}h. Reply VERIFY ${ticketNum} once resolved.`;

  return NextResponse.json(
    {
      mode: 'committed',
      report: stripEmbedding(newReport),
      sms_reply: smsReply,
    },
    { status: 201 }
  );
}
