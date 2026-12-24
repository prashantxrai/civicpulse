import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { computeImageEmbedding, findDuplicates } from '@/lib/server/ai';
import { extractBearerToken, verifyTokenActive } from '@/lib/server/auth';
import { estimateReportBoq } from '@/lib/server/boq';
import { inspectPhotoForensics } from '@/lib/server/forensics';
import { findNearestWard } from '@/lib/server/gis';
import { checkRateLimit, getClientIp } from '@/lib/server/rateLimit';
import { loadState, pushNotification, saveState, stripEmbedding } from '@/lib/server/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface CorridorPreset {
  id: string;
  name: string;
  city: string;
  source: string;
  lat: number;
  lng: number;
  address: string;
  detected_category: string;
  severity: 'high' | 'critical';
  urgency_score: number;
  surface_delta_pct: number;
  title: string;
  summary: string;
  image_url: string;
}

const CORRIDOR_PRESETS: CorridorPreset[] = [
  {
    id: 'sat-blr-orr',
    name: 'Outer Ring Road · Bellandur–Marathahalli Flyover Ramp',
    city: 'Bengaluru',
    source: 'Sentinel-2 + Mapillary Dashcam Frame Delta',
    lat: 12.9689,
    lng: 77.7476,
    address: 'ORR Service Road near Hoodi–ITPL Approach, Whitefield',
    detected_category: 'pothole',
    severity: 'critical',
    urgency_score: 91.8,
    surface_delta_pct: 42.6,
    title: 'Satellite/Street-Cam Detected: 3.2m Asphalt Subsidence on ORR Approach',
    summary: 'Automated street-level dashcam & Sentinel optical change-detection flagged a 42.6% asphalt fracture expansion over the past 72 hours before any citizen complaint.',
    image_url: '/uploads/seed/pothole_before.png',
  },
  {
    id: 'sat-blr-ind',
    name: 'Indiranagar 80ft Road · Storm Drain Shoulder',
    city: 'Bengaluru',
    source: 'Cartosat-3 Urban Ortho + Fleet Dashcam CV',
    lat: 12.9773,
    lng: 77.6419,
    address: '80 Feet Road North Verge, Indiranagar',
    detected_category: 'illegal_dumping',
    severity: 'high',
    urgency_score: 80.4,
    surface_delta_pct: 58.1,
    title: 'Satellite Change Detection: Overnight C&D Rubble Pile on Storm Shoulder',
    summary: 'Multi-pass imagery comparison detected 4.1 sq.m fresh construction rubble obstructing the stormwater drain shoulder.',
    image_url: '/uploads/seed/dumping_before.png',
  },
  {
    id: 'sat-pnq-paud',
    name: 'Pune Paud Road · Metro Viaduct Carriageway',
    city: 'Pune',
    source: 'BMTC/PMPML Bus Dashcam Edge-CV Feed',
    lat: 18.5078,
    lng: 73.8082,
    address: 'Paud Road Viaduct Pillar 48, Kothrud, Pune',
    detected_category: 'pothole',
    severity: 'critical',
    urgency_score: 89.6,
    surface_delta_pct: 37.9,
    title: 'Transit Bus Dashcam CV: Deep Carriageway Edge Crater near Pillar 48',
    summary: 'PMPML route bus forward camera detected repeat wheel-path crater causing bus lane swerving.',
    image_url: '/uploads/seed/pothole_before.png',
  },
  {
    id: 'sat-idr-ab',
    name: 'Indore AB Road · Vijay Nagar BRTS Corridor',
    city: 'Indore',
    source: 'AICTSL iBus Dashcam + Optical Ortho Scan',
    lat: 22.7536,
    lng: 75.8931,
    address: 'AB Road BRTS Dedicated Lane, Vijay Nagar, Indore',
    detected_category: 'damaged_infrastructure',
    severity: 'high',
    urgency_score: 82.2,
    surface_delta_pct: 31.4,
    title: 'Corridor Cam Detected: Dislodged BRTS Kerb Divider & Footpath Slab',
    summary: 'Automated forward-vision scan flagged broken precast median slab encroaching into pedestrian crossing.',
    image_url: '/uploads/seed/infra_before.png',
  },
];

export async function GET() {
  const state = await loadState();
  const recentDetections = state.reports
    .filter((r) => r.intake_channel === 'satellite_cv')
    .slice(0, 10)
    .map(stripEmbedding);

  return NextResponse.json({
    corridors: CORRIDOR_PRESETS,
    recent_detections: recentDetections,
    engine: 'civicpulse-ortho-dashcam-delta-v1',
  });
}

export async function POST(req: NextRequest) {
  const rl = checkRateLimit({
    key: `imagery-scan:${getClientIp(req)}`,
    limit: 20,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json({ error: 'Rate limit exceeded for imagery scans.' }, { status: 429 });
  }

  let body: { corridor_id?: string; commit?: boolean } = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }

  const preset =
    CORRIDOR_PRESETS.find((c) => c.id === body.corridor_id) || CORRIDOR_PRESETS[0];

  const token = extractBearerToken(req);
  const authPayload = token ? await verifyTokenActive(token) : null;
  const shouldCommit = Boolean(body.commit && authPayload);

  const state = await loadState(shouldCommit);
  const ward = findNearestWard(preset.lat, preset.lng, state.wards);
  const embedding = computeImageEmbedding(Buffer.from(`${preset.id}:${preset.lat}:${preset.lng}`));
  const duplicates = findDuplicates({
    lat: preset.lat,
    lng: preset.lng,
    category: preset.detected_category,
    embedding,
    reports: state.reports,
  });

  const boq = estimateReportBoq({
    category: preset.detected_category,
    severity: preset.severity,
    urgency_score: preset.urgency_score,
    title: preset.title,
    description: preset.summary,
  });

  if (!shouldCommit) {
    return NextResponse.json({
      mode: 'preview',
      corridor: preset,
      matched_ward: { id: ward.id, code: ward.code, name: ward.name, city: ward.city },
      duplicates,
      boq_estimate: boq,
      note: authPayload
        ? 'Pass commit: true to auto-open a municipal ticket from this detection.'
        : 'Sign in as Authority or Citizen to commit system-detected tickets to the live dispatch queue.',
    });
  }

  const ticketNum = state.nextTicketNum++;
  const id = `rep-${ticketNum}`;
  const ticketCode = `CP-SAT-${ticketNum}`;
  const now = new Date().toISOString();

  const newReport = {
    id,
    ticket_code: ticketCode,
    city: ward.city || preset.city,
    title: preset.title,
    description: `${preset.summary} [Source: ${preset.source}, Surface Delta: ${preset.surface_delta_pct}%]`,
    category: preset.detected_category,
    severity: preset.severity,
    urgency_score: preset.urgency_score,
    is_urgent: preset.severity === 'critical' || preset.urgency_score >= 85,
    status: 'triaged' as const,
    department:
      preset.detected_category === 'pothole'
        ? 'Roads & Infrastructure (BBMP)'
        : preset.detected_category === 'illegal_dumping'
          ? 'Solid Waste Enforcement'
          : 'Civil & Public Works',
    ward_id: ward.id,
    ward_name: ward.name,
    ward_zone: ward.zone,
    address: preset.address,
    lat: preset.lat,
    lng: preset.lng,
    image_url: preset.image_url,
    after_image_url: null,
    ai_analysis: {
      engine: 'civicpulse-ortho-dashcam-delta-v1',
      category: preset.detected_category,
      confidence: 0.94,
      severity: preset.severity,
      urgency_score: preset.urgency_score,
      is_urgent: preset.severity === 'critical',
      recommended_sla_hours: preset.severity === 'critical' ? 12 : 24,
      summary: preset.summary,
      hazards: [`Optical change delta +${preset.surface_delta_pct}% over 72h baseline`, 'Detected proactively prior to citizen complaint'],
      duplicates,
    },
    verification_analysis: null,
    reporter_id: authPayload!.sub,
    reporter_name: 'CivicPulse Satellite & Dashcam Sentinel',
    assigned_worker_id: null,
    assigned_worker_name: null,
    upvotes: 1,
    repair_cost_inr: boq.total_estimate_inr,
    boq_estimate: boq,
    photo_forensics: inspectPhotoForensics({ buffer: null, captureChannel: 'system_sensor' }),
    intake_channel: 'satellite_cv' as const,
    sla_deadline: new Date(Date.now() + (preset.severity === 'critical' ? 12 : 24) * 3600 * 1000).toISOString(),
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
    actor_name: 'Ortho & Dashcam CV Sentinel',
    actor_role: authPayload!.role,
    event_type: 'system_detected',
    message: `Proactive imagery scan opened ${ticketCode} (${preset.surface_delta_pct}% surface fracture delta in ${ward.name}).`,
    created_at: now,
  });

  for (const authUser of state.users.filter((u) => u.role === 'authority')) {
    await pushNotification(state, {
      user_id: authUser.id,
      report_id: id,
      title: `Satellite/Dashcam Hazard · ${ward.name}`,
      body: `${ticketCode}: ${preset.title}`,
    });
  }

  await saveState(state);
  return NextResponse.json({ mode: 'committed', report: stripEmbedding(newReport), duplicates }, { status: 201 });
}
