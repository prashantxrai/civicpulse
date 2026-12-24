import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { computeImageEmbedding, findDuplicates } from '@/lib/server/ai';
import { extractBearerToken, verifyTokenActive } from '@/lib/server/auth';
import { estimateReportBoq } from '@/lib/server/boq';
import { findNearestWard } from '@/lib/server/gis';
import { checkRateLimit, getClientIp } from '@/lib/server/rateLimit';
import { loadState, saveState, stripEmbedding } from '@/lib/server/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SAMPLE_SOCIAL_POSTS = [
  {
    id: 'soc-1',
    platform: 'X / Public Civic Feed',
    handle: '@blr_commuter',
    city: 'Bengaluru',
    post_text: '#BBMP dangerous uncovered manhole right near Indiranagar CMH Metro Gate B! Two bikes almost fell in tonight.',
  },
  {
    id: 'soc-2',
    platform: 'X / Citizen Watch',
    handle: '@whitefield_rising_alert',
    city: 'Bengaluru',
    post_text: 'Massive water pipeline burst flooding ITPL Main Road near Hoodi Circle in Whitefield since morning #BWSSB',
  },
  {
    id: 'soc-3',
    platform: 'Local News Wire',
    handle: '@pune_traffic_pulse',
    city: 'Pune',
    post_text: '@PMCPune deep potholes reopened on Paud Road Kothrud right after last month patch work, major jam!',
  },
];

function extractCivicIntent(text: string): {
  category: string;
  severity: 'medium' | 'high' | 'critical';
  urgency: number;
  landmarkHint: string;
  coords: { lat: number; lng: number };
} {
  const lower = text.toLowerCase();
  let category = 'pothole';
  let severity: 'medium' | 'high' | 'critical' = 'high';
  let urgency = 82;

  if (lower.includes('manhole') || lower.includes('uncovered')) {
    category = 'open_manhole';
    severity = 'critical';
    urgency = 95;
  } else if (lower.includes('water') || lower.includes('pipeline') || lower.includes('burst') || lower.includes('bwssb')) {
    category = 'water_leakage';
    severity = 'critical';
    urgency = 89;
  } else if (lower.includes('garbage') || lower.includes('trash') || lower.includes('waste')) {
    category = 'garbage_dump';
    severity = 'high';
    urgency = 78;
  } else if (lower.includes('drain') || lower.includes('flood') || lower.includes('waterlog')) {
    category = 'drainage_blockage';
    severity = 'high';
    urgency = 84;
  } else if (lower.includes('light') || lower.includes('dark')) {
    category = 'broken_streetlight';
    severity = 'medium';
    urgency = 68;
  }

  let coords = { lat: 12.9782, lng: 77.6386 };
  let landmarkHint = 'Indiranagar CMH Road';
  if (lower.includes('whitefield') || lower.includes('itpl') || lower.includes('hoodi')) {
    coords = { lat: 12.9701, lng: 77.7491 };
    landmarkHint = 'ITPL Main Road, Whitefield';
  } else if (lower.includes('koramangala') || lower.includes('sony world')) {
    coords = { lat: 12.9359, lng: 77.6249 };
    landmarkHint = '80ft Road, Koramangala';
  } else if (lower.includes('hsr')) {
    coords = { lat: 12.9122, lng: 77.6445 };
    landmarkHint = '27th Main, HSR Layout';
  } else if (lower.includes('kothrud') || lower.includes('paud')) {
    coords = { lat: 18.5081, lng: 73.8068 };
    landmarkHint = 'Paud Road, Kothrud, Pune';
  } else if (lower.includes('koregaon')) {
    coords = { lat: 18.5366, lng: 73.8948 };
    landmarkHint = 'Koregaon Park, Pune';
  } else if (lower.includes('vijay nagar') || lower.includes('indore')) {
    coords = { lat: 22.7528, lng: 75.8939 };
    landmarkHint = 'Vijay Nagar Square, Indore';
  }

  return { category, severity, urgency, landmarkHint, coords };
}

export async function GET() {
  return NextResponse.json({
    sample_posts: SAMPLE_SOCIAL_POSTS,
    engine: 'civicpulse-social-geo-ner-v1',
  });
}

export async function POST(req: NextRequest) {
  const rl = checkRateLimit({
    key: `social-listen:${getClientIp(req)}`,
    limit: 25,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json({ error: 'Rate limit exceeded' }, { status: 429 });
  }

  let body: { post_text?: string; handle?: string; platform?: string; commit?: boolean } = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }

  const rawPost = String(body.post_text || SAMPLE_SOCIAL_POSTS[0].post_text).trim().slice(0, 500);
  const handle = String(body.handle || '@citizen_watch').trim().slice(0, 60);
  const extracted = extractCivicIntent(rawPost);

  const token = extractBearerToken(req);
  const authPayload = token ? await verifyTokenActive(token) : null;
  const shouldCommit = Boolean(body.commit && authPayload);

  const state = await loadState(shouldCommit);
  const ward = findNearestWard(extracted.coords.lat, extracted.coords.lng, state.wards);
  const embedding = computeImageEmbedding(Buffer.from(rawPost));
  const duplicates = findDuplicates({
    lat: extracted.coords.lat,
    lng: extracted.coords.lng,
    category: extracted.category,
    embedding,
    reports: state.reports,
  });

  if (!shouldCommit) {
    return NextResponse.json({
      mode: 'preview',
      parsed: {
        post_text: rawPost,
        handle,
        category: extracted.category,
        severity: extracted.severity,
        urgency_score: extracted.urgency,
        landmark: extracted.landmarkHint,
        lat: extracted.coords.lat,
        lng: extracted.coords.lng,
        ward_name: ward.name,
        city: ward.city,
      },
      matched_open_tickets: duplicates,
      recommended_action:
        duplicates.length > 0
          ? `Corroborate & boost existing ticket ${duplicates[0].ticket_code} (${duplicates[0].distance_meters}m away)`
          : `Create new ${extracted.severity.toUpperCase()} ticket in ${ward.name}`,
    });
  }

  if (duplicates.length > 0) {
    const existing = state.reports.find((r) => r.id === duplicates[0].report_id);
    if (existing) {
      existing.upvotes += 1;
      existing.updated_at = new Date().toISOString();
      state.events.unshift({
        id: `evt-${crypto.randomUUID().slice(0, 8)}`,
        report_id: existing.id,
        actor_id: authPayload!.sub,
        actor_name: `Social Listener (${handle})`,
        actor_role: authPayload!.role,
        event_type: 'social_corroborated',
        message: `Corroborated via social mention from ${handle}: "${rawPost.slice(0, 140)}"`,
        created_at: existing.updated_at,
      });
      await saveState(state);
      return NextResponse.json({
        mode: 'corroborated_existing',
        report: stripEmbedding(existing),
        duplicates,
      });
    }
  }

  const boq = estimateReportBoq({
    category: extracted.category,
    severity: extracted.severity,
    urgency_score: extracted.urgency,
    description: rawPost,
  });

  const ticketNum = state.nextTicketNum++;
  const id = `rep-${ticketNum}`;
  const ticketCode = `CP-SOC-${ticketNum}`;
  const now = new Date().toISOString();

  const newReport = {
    id,
    ticket_code: ticketCode,
    city: ward.city || 'Bengaluru',
    title: `Social Alert (${handle}): ${extracted.category.replace('_', ' ')} near ${extracted.landmarkHint}`,
    description: `Extracted from public civic post (${handle}): "${rawPost}"`,
    category: extracted.category,
    severity: extracted.severity,
    urgency_score: extracted.urgency,
    is_urgent: extracted.severity === 'critical',
    status: 'triaged' as const,
    department: 'Municipal Rapid Response',
    ward_id: ward.id,
    ward_name: ward.name,
    ward_zone: ward.zone,
    address: extracted.landmarkHint,
    lat: extracted.coords.lat,
    lng: extracted.coords.lng,
    image_url: '/uploads/seed/pothole_before.png',
    after_image_url: null,
    ai_analysis: {
      engine: 'civicpulse-social-geo-ner-v1',
      category: extracted.category,
      confidence: 0.88,
      severity: extracted.severity,
      urgency_score: extracted.urgency,
      is_urgent: extracted.severity === 'critical',
      recommended_sla_hours: extracted.severity === 'critical' ? 12 : 24,
      summary: `Geo-parsed public complaint mapped to ${ward.name} (${ward.code}).`,
    },
    verification_analysis: null,
    reporter_id: authPayload!.sub,
    reporter_name: `Social Intake (${handle})`,
    assigned_worker_id: null,
    assigned_worker_name: null,
    upvotes: 2,
    repair_cost_inr: boq.total_estimate_inr,
    boq_estimate: boq,
    intake_channel: 'social_listening' as const,
    sla_deadline: new Date(Date.now() + 18 * 3600 * 1000).toISOString(),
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
    actor_id: authPayload!.sub,
    actor_name: `Social Listener (${handle})`,
    actor_role: authPayload!.role,
    event_type: 'created',
    message: `Opened ${ticketCode} from social listening feed in ${ward.name}.`,
    created_at: now,
  });

  await saveState(state);
  return NextResponse.json({ mode: 'committed_new', report: stripEmbedding(newReport) }, { status: 201 });
}
