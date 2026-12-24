import type { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { CivicReport } from '@/lib/api';
import { computeImageEmbedding, cosineSimilarity, findDuplicates } from '@/lib/server/ai';
import {
  hashPassword,
  isJtiRevokedInMemory,
  revokeJwtToken,
  signToken,
  verifyPassword,
  verifyToken,
  verifyTokenActive,
} from '@/lib/server/auth';
import { checkRateLimit, getClientIp } from '@/lib/server/rateLimit';

function makeMockReport(overrides: Partial<CivicReport> & { embedding?: number[] } = {}): CivicReport & { embedding?: number[] } {
  return {
    id: 'rep-test-1',
    ticket_code: 'CP-TEST-1',
    title: 'Open manhole near gate',
    description: 'Uncovered chamber on footpath',
    category: 'open_manhole',
    severity: 'critical',
    urgency_score: 95,
    is_urgent: true,
    status: 'reported',
    city: 'Bengaluru',
    ward_id: 'ward-1',
    ward_name: 'Indiranagar',
    ward_zone: 'East Zone',
    department: 'Stormwater & Drainage Wing',
    address: 'CMH Road',
    lat: 12.9784,
    lng: 77.6408,
    image_url: '/uploads/seed/manhole_before.png',
    after_image_url: null,
    ai_analysis: { confidence: 0.94, reasoning: [] },
    verification_analysis: null,
    reporter_id: 'usr-cit-1',
    reporter_name: 'Citizen One',
    assigned_worker_id: null,
    assigned_worker_name: null,
    upvotes: 3,
    contractor_name: null,
    repair_cost_inr: null,
    warranty_days: undefined,
    warranty_expires_at: null,
    warranty_breach: false,
    warranty_parent_code: null,
    sla_deadline: new Date(Date.now() + 3600_000).toISOString(),
    resolved_at: null,
    citizen_verified: false,
    citizen_feedback: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    ...overrides,
  };
}

describe('Auth Scrypt & JWT JTI Revocation', () => {
  const originalDbUrl = process.env.DATABASE_URL;

  beforeEach(() => {
    delete process.env.DATABASE_URL;
  });

  afterEach(() => {
    if (originalDbUrl !== undefined) {
      process.env.DATABASE_URL = originalDbUrl;
    } else {
      delete process.env.DATABASE_URL;
    }
  });

  it('hashes and verifies passwords with scrypt timing-safe check', () => {
    const hash = hashPassword('CivicPulse!2026');
    expect(hash).toContain(':');
    expect(verifyPassword('CivicPulse!2026', hash)).toBe(true);
    expect(verifyPassword('WrongPassword', hash)).toBe(false);
    expect(verifyPassword('CivicPulse!2026', 'malformed')).toBe(false);
  });

  it('signs valid JWTs and rejects them after JTI revocation', async () => {
    const token = signToken({
      id: 'usr-test-auth',
      role: 'authority',
      email: 'commissioner@bbmp.gov.in',
    });

    const decoded = verifyToken(token);
    expect(decoded).not.toBeNull();
    expect(decoded?.sub).toBe('usr-test-auth');
    expect(decoded?.jti).toBeTruthy();

    const activeBefore = await verifyTokenActive(token);
    expect(activeBefore?.role).toBe('authority');

    await revokeJwtToken(token);
    expect(isJtiRevokedInMemory(decoded!.jti!)).toBe(true);

    const activeAfter = await verifyTokenActive(token);
    expect(activeAfter).toBeNull();
  });
});

describe('Vision Embedding & Geo-Duplicate Detection', () => {
  it('computes deterministic normalized 64-dim image embeddings', () => {
    const bufA = Buffer.from('civicpulse-sample-pothole-frame-001'.repeat(20));
    const bufB = Buffer.from('civicpulse-different-streetlight-099'.repeat(20));

    const embA1 = computeImageEmbedding(bufA);
    const embA2 = computeImageEmbedding(bufA);
    const embB = computeImageEmbedding(bufB);

    expect(embA1).toHaveLength(64);
    expect(embA1).toEqual(embA2);
    expect(cosineSimilarity(embA1, embA2)).toBeCloseTo(1, 4);
    expect(cosineSimilarity(embA1, embB)).toBeLessThan(0.99);
  });

  it('flags nearby matching issues as duplicates and excludes resolved/distant ones', () => {
    const queryEmb = computeImageEmbedding(Buffer.from('open-manhole-indiranagar-sample'.repeat(16)));
    const nearbyActive = makeMockReport({
      id: 'rep-near',
      ticket_code: 'CP-NEAR-1',
      lat: 12.9785,
      lng: 77.6409,
      category: 'open_manhole',
      status: 'assigned',
      embedding: queryEmb,
    });
    const distantReport = makeMockReport({
      id: 'rep-far',
      ticket_code: 'CP-FAR-2',
      lat: 13.0827,
      lng: 77.5946,
      category: 'open_manhole',
      embedding: queryEmb,
    });
    const resolvedNearby = makeMockReport({
      id: 'rep-resolved',
      ticket_code: 'CP-DONE-3',
      lat: 12.9785,
      lng: 77.6409,
      status: 'verified_resolved',
      embedding: queryEmb,
    });

    const matches = findDuplicates({
      lat: 12.9784,
      lng: 77.6408,
      category: 'open_manhole',
      embedding: queryEmb,
      reports: [nearbyActive, distantReport, resolvedNearby],
    });

    expect(matches).toHaveLength(1);
    expect(matches[0].report_id).toBe('rep-near');
    expect(matches[0].duplicate_score).toBeGreaterThanOrEqual(0.62);
    expect(matches[0].same_category).toBe(true);
  });
});

describe('Rate Limiter & Client IP Extraction', () => {
  it('enforces sliding window quota per key and isolates keys', () => {
    const key = `unit-rl-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const first = checkRateLimit({ key, limit: 2, windowMs: 10_000 });
    const second = checkRateLimit({ key, limit: 2, windowMs: 10_000 });
    const blocked = checkRateLimit({ key, limit: 2, windowMs: 10_000 });
    const otherKey = checkRateLimit({ key: `${key}-other`, limit: 2, windowMs: 10_000 });

    expect(first.allowed).toBe(true);
    expect(first.remaining).toBe(1);
    expect(second.allowed).toBe(true);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSec).toBeGreaterThanOrEqual(1);
    expect(otherKey.allowed).toBe(true);
  });

  it('extracts client IP prioritizing Vercel forwarded headers safely', () => {
    const mockReq = (headersMap: Record<string, string>) =>
      ({
        headers: {
          get: (name: string) => headersMap[name.toLowerCase()] ?? null,
        },
      }) as unknown as NextRequest;

    expect(
      getClientIp(mockReq({ 'x-vercel-forwarded-for': '203.0.113.10, 10.0.0.1', 'x-real-ip': '198.51.100.2' }))
    ).toBe('203.0.113.10');
    expect(getClientIp(mockReq({ 'x-forwarded-for': '192.0.2.55, 10.0.0.2' }))).toBe('192.0.2.55');
    expect(getClientIp(mockReq({}))).toBe('127.0.0.1');
  });
});
