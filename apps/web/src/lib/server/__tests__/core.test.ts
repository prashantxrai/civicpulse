import { describe, expect, it } from 'vitest';
import { signToken, verifyToken } from '@/lib/server/auth';
import { estimateReportBoq } from '@/lib/server/boq';
import { computeAuditChain, inspectPhotoForensics } from '@/lib/server/forensics';
import {
  buildWardPolygon,
  detectHotspots,
  findNearestWard,
  haversineMeters,
  pointInPolygon,
  type WardRecord,
} from '@/lib/server/gis';
import { validateImageBuffer } from '@/lib/server/media';
import { generateTotpCode, generateTotpSecret, verifyTotpCode } from '@/lib/server/totp';

describe('Spatial GIS & Polygons', () => {
  const sampleWard: WardRecord = {
    id: 'ward-01',
    code: 'BLR-W080',
    name: 'Indiranagar',
    zone: 'East Zone',
    city: 'Bengaluru',
    department_head: 'Nodal Officer',
    center_lat: 12.9784,
    center_lng: 77.6408,
    radius_meters: 1450,
    population: 64200,
  };

  it('generates valid 8-vertex GeoJSON polygons and matches interior points', () => {
    const poly = buildWardPolygon(sampleWard);
    expect(poly.length).toBe(8);
    expect(pointInPolygon(sampleWard.center_lat, sampleWard.center_lng, poly)).toBe(true);
    expect(pointInPolygon(18.52, 73.85, poly)).toBe(false);
    expect(haversineMeters(12.9784, 77.6408, 12.9784, 77.6408)).toBe(0);
    expect(findNearestWard(12.9781, 77.639, [sampleWard]).id).toBe('ward-01');
  });

  it('clusters nearby open reports into DBSCAN hotspots', () => {
    const baseReport = {
      id: 'r1',
      ticket_code: 'CP-1',
      title: 'Pothole',
      description: 'Deep',
      category: 'pothole',
      severity: 'critical' as const,
      urgency_score: 92,
      is_urgent: true,
      status: 'reported' as const,
      department: 'Roads',
      ward_id: 'ward-01',
      ward_name: 'Indiranagar',
      ward_zone: 'East Zone',
      address: '100ft Rd',
      lat: 12.9784,
      lng: 77.6408,
      image_url: null,
      after_image_url: null,
      ai_analysis: {},
      verification_analysis: null,
      reporter_id: 'u1',
      reporter_name: 'Citizen',
      assigned_worker_id: null,
      assigned_worker_name: null,
      upvotes: 1,
      sla_deadline: null,
      resolved_at: null,
      citizen_verified: null,
      citizen_feedback: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    const spots = detectHotspots([
      baseReport,
      { ...baseReport, id: 'r2', lat: 12.9789, lng: 77.6411 },
    ]);
    expect(spots.length).toBe(1);
    expect(spots[0].issue_count).toBe(2);
    expect(spots[0].risk_level).toBe('critical');
  });
});

describe('BoQ, Audit Hash Chain & Forensics', () => {
  it('computes itemized INR Bill of Quantities for potholes', () => {
    const boq = estimateReportBoq({
      category: 'pothole',
      severity: 'critical',
      title: 'Multiple craters across two lanes',
    });
    expect(boq.materials.length).toBeGreaterThanOrEqual(3);
    expect(boq.total_estimate_inr).toBe(boq.material_subtotal_inr + boq.labor_cost_inr);
  });

  it('produces tamper-evident SHA-256 hash links across chronological events', () => {
    const chain = computeAuditChain([
      {
        id: 'e1',
        report_id: 'rep-1',
        actor_id: 'u1',
        actor_name: 'Citizen',
        actor_role: 'citizen',
        event_type: 'created',
        message: 'Opened',
        created_at: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'e2',
        report_id: 'rep-1',
        actor_id: 'u2',
        actor_name: 'Authority',
        actor_role: 'authority',
        event_type: 'assigned',
        message: 'Assigned',
        created_at: '2026-01-01T01:00:00.000Z',
      },
    ]);
    expect(chain.integrity_verified).toBe(true);
    expect(chain.chain_root_hash).toHaveLength(64);
    expect(chain.events[0].prev_hash).toBe(chain.events[1].event_hash);
  });

  it('flags synthetic script markers inside uploaded media buffers', () => {
    const malicious = Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]),
      Buffer.from('<script>alert(1)</script>'),
    ]);
    expect(() => validateImageBuffer(malicious)).toThrow(/Security policy blocked/);

    const cleanPngHeader = Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]),
      Buffer.from('IHDR_SAFE_PIXEL_BYTES'),
    ]);
    expect(validateImageBuffer(cleanPngHeader).mime).toBe('image/png');
    const forensics = inspectPhotoForensics({ buffer: null, captureChannel: 'live_camera' });
    expect(forensics.authentic).toBe(true);
  });
});

describe('Auth JWTs & RFC 6238 TOTP 2FA', () => {
  it('signs HS256 JWTs with unique jti claim', () => {
    process.env.JWT_SECRET = 'vitest-secret-key-32-bytes-minimum-ok';
    const token = signToken({ id: 'usr-1', role: 'authority', email: 'auth@civicpulse.in' });
    const verified = verifyToken(token);
    expect(verified?.sub).toBe('usr-1');
    expect(verified?.role).toBe('authority');
    expect(verified?.jti).toBeTruthy();
  });

  it('generates and verifies 6-digit TOTP codes accurately', () => {
    const secret = generateTotpSecret();
    const now = Date.now();
    const code = generateTotpCode(secret, now);
    expect(code).toMatch(/^\d{6}$/);
    expect(verifyTotpCode(secret, code, now)).toBe(true);
    expect(verifyTotpCode(secret, '000000', now)).toBe(false);
  });
});
