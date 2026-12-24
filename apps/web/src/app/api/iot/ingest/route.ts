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

interface SensorNode {
  sensor_id: string;
  sensor_type: 'ultrasonic_drain_level' | 'smart_streetlight_current' | 'water_main_pressure';
  label: string;
  city: string;
  lat: number;
  lng: number;
  address: string;
  threshold_rule: string;
  sample_breach_value: number;
  unit: string;
  mapped_category: string;
  image_url: string;
}

const IOT_SENSOR_NODES: SensorNode[] = [
  {
    sensor_id: 'IOT-SWD-BLR-09',
    sensor_type: 'ultrasonic_drain_level',
    label: 'Sony World Raja Kaluve Ultrasonic Level Telemetry',
    city: 'Bengaluru',
    lat: 12.9363,
    lng: 77.6254,
    address: '80ft Road Culvert, Koramangala 4th Block',
    threshold_rule: 'Trigger critical alert when culvert fill >= 82%',
    sample_breach_value: 91.4,
    unit: '% capacity',
    mapped_category: 'drainage_blockage',
    image_url: '/uploads/seed/drainage_before.png',
  },
  {
    sensor_id: 'IOT-SLP-BLR-44',
    sensor_type: 'smart_streetlight_current',
    label: 'CCMS Smart Streetlight Feeder Panel #44',
    city: 'Bengaluru',
    lat: 12.9117,
    lng: 77.6458,
    address: '19th Main Agara Walkway Feeder, HSR Layout',
    threshold_rule: 'Trigger fault when nocturnal current < 0.2A across >= 3 poles',
    sample_breach_value: 0.0,
    unit: 'Amps',
    mapped_category: 'broken_streetlight',
    image_url: '/uploads/seed/streetlight_before.png',
  },
  {
    sensor_id: 'IOT-WTR-PNQ-17',
    sensor_type: 'water_main_pressure',
    label: 'PMC Acoustic Trunk Main Pressure Node #17',
    city: 'Pune',
    lat: 18.5311,
    lng: 73.8451,
    address: 'JM Road Trunk Main Chamber, Shivajinagar, Pune',
    threshold_rule: 'Trigger burst alert when pressure drop >= 35%',
    sample_breach_value: 46.8,
    unit: '% pressure drop',
    mapped_category: 'water_leakage',
    image_url: '/uploads/seed/water_before.png',
  },
];

export async function GET() {
  const state = await loadState();
  const iotTickets = state.reports
    .filter((r) => r.intake_channel === 'iot_sensor')
    .slice(0, 10)
    .map(stripEmbedding);

  return NextResponse.json({
    sensors: IOT_SENSOR_NODES,
    recent_iot_tickets: iotTickets,
    webhook_auth_mode: process.env.IOT_WEBHOOK_SECRET ? 'x-iot-api-key' : 'session-or-preview',
  });
}

export async function POST(req: NextRequest) {
  const rl = checkRateLimit({
    key: `iot-ingest:${getClientIp(req)}`,
    limit: 30,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json({ error: 'IoT webhook rate limit exceeded' }, { status: 429 });
  }

  let body: {
    sensor_id?: string;
    reading_value?: number;
    commit?: boolean;
  } = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON telemetry payload' }, { status: 400 });
  }

  const node =
    IOT_SENSOR_NODES.find((s) => s.sensor_id === body.sensor_id) || IOT_SENSOR_NODES[0];
  const reading =
    typeof body.reading_value === 'number' && Number.isFinite(body.reading_value)
      ? body.reading_value
      : node.sample_breach_value;

  const breach =
    node.sensor_type === 'ultrasonic_drain_level'
      ? reading >= 82
      : node.sensor_type === 'smart_streetlight_current'
        ? reading < 0.2
        : reading >= 35;

  const configuredSecret = process.env.IOT_WEBHOOK_SECRET?.trim();
  const headerKey = req.headers.get('x-iot-api-key')?.trim();
  const validWebhookSecret = Boolean(configuredSecret && headerKey && headerKey === configuredSecret);

  const token = extractBearerToken(req);
  const authPayload = token ? await verifyTokenActive(token) : null;
  const canCommit = Boolean(body.commit && breach && (validWebhookSecret || authPayload));

  const state = await loadState(canCommit);
  const ward = findNearestWard(node.lat, node.lng, state.wards);
  const severity: 'high' | 'critical' =
    node.sensor_type === 'smart_streetlight_current' ? 'high' : 'critical';
  const urgencyScore = severity === 'critical' ? 93.2 : 79.4;
  const title = `IoT Telemetry Alert (${node.sensor_id}): ${node.label} @ ${reading} ${node.unit}`;
  const description = `Automated LoRaWAN/NB-IoT sensor ${node.sensor_id} breached threshold (${node.threshold_rule}). Live reading: ${reading} ${node.unit}.`;

  const boq = estimateReportBoq({
    category: node.mapped_category,
    severity,
    urgency_score: urgencyScore,
    title,
    description,
  });

  if (!canCommit) {
    return NextResponse.json({
      mode: 'preview',
      threshold_breached: breach,
      sensor: node,
      reading_value: reading,
      matched_ward: { id: ward.id, code: ward.code, name: ward.name, city: ward.city },
      boq_estimate: boq,
    });
  }

  const embedding = computeImageEmbedding(Buffer.from(`${node.sensor_id}:${reading}`));
  const duplicates = findDuplicates({
    lat: node.lat,
    lng: node.lng,
    category: node.mapped_category,
    embedding,
    reports: state.reports,
  });

  const ticketNum = state.nextTicketNum++;
  const id = `rep-${ticketNum}`;
  const ticketCode = `CP-IOT-${ticketNum}`;
  const now = new Date().toISOString();

  const newReport = {
    id,
    ticket_code: ticketCode,
    city: ward.city || node.city,
    title,
    description,
    category: node.mapped_category,
    severity,
    urgency_score: urgencyScore,
    is_urgent: severity === 'critical',
    status: 'triaged' as const,
    department:
      node.mapped_category === 'drainage_blockage'
        ? 'Stormwater & Drainage Wing'
        : node.mapped_category === 'water_leakage'
          ? 'Water Supply & BWSSB'
          : 'Electrical & Street Lighting',
    ward_id: ward.id,
    ward_name: ward.name,
    ward_zone: ward.zone,
    address: node.address,
    lat: node.lat,
    lng: node.lng,
    image_url: node.image_url,
    after_image_url: null,
    ai_analysis: {
      engine: 'civicpulse-iot-threshold-guard-v1',
      category: node.mapped_category,
      confidence: 0.98,
      severity,
      urgency_score: urgencyScore,
      is_urgent: severity === 'critical',
      recommended_sla_hours: severity === 'critical' ? 6 : 18,
      summary: description,
      hazards: [`Telemetry reading ${reading} ${node.unit}`, node.threshold_rule],
      duplicates,
    },
    verification_analysis: null,
    reporter_id: authPayload?.sub || 'usr-auth-1',
    reporter_name: `IoT Node ${node.sensor_id}`,
    assigned_worker_id: null,
    assigned_worker_name: null,
    upvotes: 1,
    repair_cost_inr: boq.total_estimate_inr,
    boq_estimate: boq,
    photo_forensics: inspectPhotoForensics({ buffer: null, captureChannel: 'system_sensor' }),
    intake_channel: 'iot_sensor' as const,
    sla_deadline: new Date(Date.now() + (severity === 'critical' ? 6 : 18) * 3600 * 1000).toISOString(),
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
    actor_name: `IoT Telemetry Gateway (${node.sensor_id})`,
    actor_role: 'system_iot',
    event_type: 'iot_triggered',
    message: `Sensor ${node.sensor_id} reported ${reading} ${node.unit} in ${ward.name}; opened ${ticketCode}.`,
    created_at: now,
  });

  for (const authUser of state.users.filter((u) => u.role === 'authority')) {
    await pushNotification(state, {
      user_id: authUser.id,
      report_id: id,
      title: `IoT Sensor Breach · ${ward.name}`,
      body: `${ticketCode}: ${node.label} (${reading} ${node.unit})`,
    });
  }

  await saveState(state);
  return NextResponse.json({ mode: 'committed', report: stripEmbedding(newReport), duplicates }, { status: 201 });
}
