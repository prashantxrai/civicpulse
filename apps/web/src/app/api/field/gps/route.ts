import { NextRequest, NextResponse } from 'next/server';
import { extractBearerToken, verifyTokenActive } from '@/lib/server/auth';
import { cityNameFromParam, normalizeCityParam } from '@/lib/cities';
import { haversineMeters } from '@/lib/server/gis';
import { checkRateLimit, getClientIp } from '@/lib/server/rateLimit';
import { loadState, saveState } from '@/lib/server/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const state = await loadState();
  const cityParam = normalizeCityParam(req.nextUrl.searchParams.get('city'));
  const targetCity = cityNameFromParam(cityParam);

  const crews = (state.crewLocations || [])
    .filter((c) => !targetCity || c.city.toLowerCase() === targetCity.toLowerCase())
    .map((c) => {
      const target = c.active_report_id
        ? state.reports.find((r) => r.id === c.active_report_id)
        : state.reports.find(
            (r) => r.assigned_worker_id === c.worker_id && r.status !== 'verified_resolved'
          );
      if (!target) return c;
      const distM = Math.round(haversineMeters(c.lat, c.lng, target.lat, target.lng));
      const etaMin = Math.max(1, Math.round((distM / 1000 / Math.max(16, c.speed_kmh || 20)) * 60));
      return {
        ...c,
        active_report_id: target.id,
        active_ticket_code: target.ticket_code,
        distance_to_target_m: distM,
        eta_minutes: distM <= 90 ? 1 : etaMin,
        status: distM <= 90 ? ('on_site' as const) : c.status,
      };
    });

  return NextResponse.json({
    city: cityParam,
    active_crews: crews.length,
    crews,
  });
}

export async function POST(req: NextRequest) {
  const rl = checkRateLimit({
    key: `crew-gps:${getClientIp(req)}`,
    limit: 60,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json({ error: 'GPS ping rate limit exceeded' }, { status: 429 });
  }

  const token = extractBearerToken(req);
  const payload = token ? await verifyTokenActive(token) : null;
  if (!payload || (payload.role !== 'field_worker' && payload.role !== 'authority')) {
    return NextResponse.json({ error: 'Field worker or authority session required' }, { status: 403 });
  }

  let body: {
    worker_id?: string;
    lat?: number;
    lng?: number;
    speed_kmh?: number;
    status?: 'en_route' | 'on_site' | 'idle';
    active_report_id?: string;
    simulate_advance?: boolean;
  } = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }

  const state = await loadState(true);
  const targetWorkerId =
    payload.role === 'authority' && body.worker_id ? body.worker_id : payload.sub;
  const worker =
    state.users.find((u) => u.id === targetWorkerId) ||
    state.users.find((u) => u.role === 'field_worker');

  if (!worker) {
    return NextResponse.json({ error: 'Field worker record not found' }, { status: 404 });
  }

  state.crewLocations = state.crewLocations || [];
  const existingIdx = state.crewLocations.findIndex((c) => c.worker_id === worker.id);
  const existing = existingIdx >= 0 ? state.crewLocations[existingIdx] : null;

  const activeReport =
    (body.active_report_id && state.reports.find((r) => r.id === body.active_report_id)) ||
    state.reports.find(
      (r) =>
        r.assigned_worker_id === worker.id &&
        r.status !== 'verified_resolved' &&
        r.status !== 'resolved_pending_verification'
    ) ||
    state.reports[0];

  let lat =
    typeof body.lat === 'number' && Number.isFinite(body.lat) && Math.abs(body.lat) <= 90
      ? body.lat
      : existing?.lat ?? 12.9785;
  let lng =
    typeof body.lng === 'number' && Number.isFinite(body.lng) && Math.abs(body.lng) <= 180
      ? body.lng
      : existing?.lng ?? 77.6395;

  if (body.simulate_advance && activeReport) {
    lat = Number((lat + (activeReport.lat - lat) * 0.45).toFixed(6));
    lng = Number((lng + (activeReport.lng - lng) * 0.45).toFixed(6));
  }

  const distM = activeReport ? Math.round(haversineMeters(lat, lng, activeReport.lat, activeReport.lng)) : null;
  const speed = typeof body.speed_kmh === 'number' ? Math.max(0, Math.min(90, body.speed_kmh)) : 22;
  const etaMin =
    distM != null ? (distM <= 90 ? 1 : Math.max(1, Math.round((distM / 1000 / Math.max(16, speed)) * 60))) : null;

  const updatedPing = {
    worker_id: worker.id,
    worker_name: worker.name,
    department: worker.department || 'Municipal Field Operations',
    city: activeReport?.city || existing?.city || 'Bengaluru',
    lat,
    lng,
    speed_kmh: distM != null && distM <= 90 ? 0 : speed,
    heading_deg: existing?.heading_deg ?? 120,
    status: body.status || (distM != null && distM <= 90 ? 'on_site' : 'en_route'),
    active_report_id: activeReport?.id || null,
    active_ticket_code: activeReport?.ticket_code || null,
    distance_to_target_m: distM,
    eta_minutes: etaMin,
    updated_at: new Date().toISOString(),
  };

  if (existingIdx >= 0) {
    state.crewLocations[existingIdx] = updatedPing;
  } else {
    state.crewLocations.push(updatedPing);
  }

  await saveState(state);
  return NextResponse.json({ crew: updatedPing });
}
