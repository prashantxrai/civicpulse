import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { extractBearerToken, verifyTokenActive } from '@/lib/server/auth';
import { checkRateLimit, getClientIp } from '@/lib/server/rateLimit';
import { loadState, saveState } from '@/lib/server/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SAMPLE_WARD_GEOJSON = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      properties: {
        code: 'HYD-W092',
        name: 'Madhapur HITEC Ward',
        zone: 'Serilingampally Zone',
        department_head: 'K. Srinivas Reddy, IAS',
        population: 94500,
      },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [78.3812, 17.4415],
            [78.3965, 17.4418],
            [78.3991, 17.4542],
            [78.3854, 17.4568],
            [78.3788, 17.4489],
            [78.3812, 17.4415],
          ],
        ],
      },
    },
    {
      type: 'Feature',
      properties: {
        code: 'HYD-W068',
        name: 'Banjara Hills Road 12',
        zone: 'Khairatabad Zone',
        department_head: 'Ananya Rao, IAS',
        population: 78200,
      },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [78.4315, 17.4092],
            [78.4488, 17.4105],
            [78.4502, 17.4228],
            [78.4342, 17.4241],
            [78.4315, 17.4092],
          ],
        ],
      },
    },
  ],
};

interface GeoJsonFeatureInput {
  properties?: Record<string, unknown>;
  geometry?: {
    type?: string;
    coordinates?: unknown;
  };
}

export async function GET() {
  const state = await loadState();
  return NextResponse.json({
    tenants: state.onboardedTenants || [],
    sample_geojson: SAMPLE_WARD_GEOJSON,
  });
}

export async function POST(req: NextRequest) {
  const rl = checkRateLimit({
    key: `tenant-onboard:${getClientIp(req)}`,
    limit: 15,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json({ error: 'Rate limit exceeded' }, { status: 429 });
  }

  let body: {
    city_name?: string;
    municipal_body?: string;
    state_name?: string;
    plan_tier?: 'pilot' | 'metro' | 'state_grid';
    sla_critical_hours?: number;
    departments?: string[];
    contact_email?: string;
    cpgrams_state_code?: string;
    geojson?: { type?: string; features?: GeoJsonFeatureInput[] };
    commit?: boolean;
  } = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }

  const cityName = String(body.city_name || 'Hyderabad').trim().slice(0, 60);
  const municipalBody = String(body.municipal_body || 'Greater Hyderabad Municipal Corporation (GHMC)').trim().slice(0, 120);
  const stateName = String(body.state_name || 'Telangana').trim().slice(0, 60);
  const planTier = ['pilot', 'metro', 'state_grid'].includes(String(body.plan_tier))
    ? (body.plan_tier as 'pilot' | 'metro' | 'state_grid')
    : 'metro';
  const slaCriticalHours = Math.max(2, Math.min(48, Number(body.sla_critical_hours) || 6));
  const departments = Array.isArray(body.departments) && body.departments.length > 0
    ? body.departments.map((d) => String(d).trim().slice(0, 80)).filter(Boolean).slice(0, 10)
    : ['Roads & Bridges', 'Stormwater & Drainage', 'Water Supply Board', 'Solid Waste Management', 'Street Lighting'];
  const contactEmail = String(body.contact_email || `commissioner@${cityName.toLowerCase().replace(/[^a-z0-9]/g, '')}.gov.in`).trim().slice(0, 100);
  const cpgramsCode = String(body.cpgrams_state_code || `GOV-${cityName.slice(0, 3).toUpperCase()}`).trim().slice(0, 20);

  const rawFeatures = Array.isArray(body.geojson?.features)
    ? body.geojson!.features!
    : SAMPLE_WARD_GEOJSON.features;

  const parsedWards = [];
  for (let i = 0; i < Math.min(rawFeatures.length, 50); i++) {
    const f = rawFeatures[i];
    const geomType = f.geometry?.type;
    const coordsRaw = f.geometry?.coordinates as number[][][] | number[][][][] | undefined;
    let ringLngLat: number[][] = [];
    if (geomType === 'Polygon' && Array.isArray(coordsRaw?.[0])) {
      ringLngLat = coordsRaw[0] as number[][];
    } else if (geomType === 'MultiPolygon' && Array.isArray(coordsRaw?.[0]?.[0])) {
      ringLngLat = (coordsRaw as number[][][][])[0][0];
    }

    const polygonLatLng: Array<[number, number]> = ringLngLat
      .filter((pt) => Array.isArray(pt) && pt.length >= 2 && Number.isFinite(Number(pt[0])) && Number.isFinite(Number(pt[1])))
      .map((pt) => [Number(Number(pt[1]).toFixed(6)), Number(Number(pt[0]).toFixed(6))]);

    if (polygonLatLng.length < 3) continue;

    const centerLat = Number(
      (polygonLatLng.reduce((s, p) => s + p[0], 0) / polygonLatLng.length).toFixed(6)
    );
    const centerLng = Number(
      (polygonLatLng.reduce((s, p) => s + p[1], 0) / polygonLatLng.length).toFixed(6)
    );
    const props = f.properties || {};

    parsedWards.push({
      code: String(props.code || `${cityName.slice(0, 3).toUpperCase()}-W${String(i + 1).padStart(3, '0')}`),
      name: String(props.name || `${cityName} Ward ${i + 1}`),
      zone: String(props.zone || 'Central Municipal Zone'),
      department_head: String(props.department_head || 'Zonal Commissioner'),
      population: Math.max(5000, Number(props.population) || 65000),
      center_lat: centerLat,
      center_lng: centerLng,
      vertices: polygonLatLng.length,
      polygon: polygonLatLng,
    });
  }

  if (parsedWards.length === 0) {
    return NextResponse.json(
      { error: 'GeoJSON must contain at least one valid Polygon or MultiPolygon feature.' },
      { status: 400 }
    );
  }

  const slug = cityName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'smartcity';
  const tenantRecord = {
    tenant_id: `ten-${slug}-${crypto.randomBytes(2).toString('hex')}`,
    city_name: cityName,
    municipal_body: municipalBody,
    state_name: stateName,
    subdomain: `${slug}.civicpulse.in`,
    plan_tier: planTier,
    ward_count: parsedWards.length,
    sla_critical_hours: slaCriticalHours,
    departments,
    contact_email: contactEmail,
    cpgrams_state_code: cpgramsCode,
    created_at: new Date().toISOString(),
  };

  const token = extractBearerToken(req);
  const authPayload = token ? await verifyTokenActive(token) : null;
  const shouldCommit = Boolean(body.commit && authPayload && authPayload.role === 'authority');

  if (!shouldCommit) {
    return NextResponse.json({
      mode: 'preview',
      tenant: tenantRecord,
      validated_wards: parsedWards,
      portal_preview_url: `https://${tenantRecord.subdomain}`,
      note: authPayload?.role === 'authority'
        ? 'Ready to activate tenant.'
        : 'Preview validated! Sign in as Authority to persist new municipal tenant registrations.',
    });
  }

  const state = await loadState(true);
  state.onboardedTenants = state.onboardedTenants || [];
  const existingIdx = state.onboardedTenants.findIndex(
    (t) => t.city_name.toLowerCase() === cityName.toLowerCase()
  );
  if (existingIdx >= 0) {
    state.onboardedTenants[existingIdx] = tenantRecord;
  } else {
    state.onboardedTenants.unshift(tenantRecord);
  }
  await saveState(state);

  return NextResponse.json(
    {
      mode: 'committed',
      tenant: tenantRecord,
      validated_wards: parsedWards,
    },
    { status: 201 }
  );
}
