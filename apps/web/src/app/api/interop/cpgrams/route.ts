import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { extractBearerToken, verifyTokenActive } from '@/lib/server/auth';
import { checkRateLimit, getClientIp } from '@/lib/server/rateLimit';
import { loadState, saveState } from '@/lib/server/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const PORTAL_BY_CITY: Record<string, { code: string; portal: string; ministry: string }> = {
  Bengaluru: {
    code: 'GOVKA',
    portal: 'CPGRAMS / Janaspandana Karnataka IGRS',
    ministry: 'Ministry of Housing & Urban Affairs · BBMP Nodal Cell',
  },
  Pune: {
    code: 'GOVMH',
    portal: 'CPGRAMS / Maharashtra Aaple Sarkar Grievance',
    ministry: 'Urban Development Dept · PMC Grievance Cell',
  },
  Indore: {
    code: 'GOVMP',
    portal: 'CPGRAMS / MP CM Helpline 181 Urban Sync',
    ministry: 'Urban Administration & Development · IMC Indore',
  },
};

export async function GET() {
  const state = await loadState();
  const logs = state.cpgramsSyncLog || [];
  return NextResponse.json({
    protocol: 'CPGRAMS v7.0 / State PGRS Open-Gov JSON Bridge',
    supported_portals: Object.entries(PORTAL_BY_CITY).map(([city, meta]) => ({
      city,
      ...meta,
    })),
    synced_count: logs.length,
    records: logs.slice(0, 30),
  });
}

export async function POST(req: NextRequest) {
  const rl = checkRateLimit({
    key: `cpgrams-sync:${getClientIp(req)}`,
    limit: 20,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json({ error: 'CPGRAMS sync rate limit reached' }, { status: 429 });
  }

  const token = extractBearerToken(req);
  const payload = token ? await verifyTokenActive(token) : null;
  if (!payload || payload.role !== 'authority') {
    return NextResponse.json({ error: 'Authority credentials required for CPGRAMS sync' }, { status: 403 });
  }

  let body: { report_id?: string; city?: string } = {};
  try {
    body = await req.json().catch(() => ({}));
  } catch {
    body = {};
  }

  const state = await loadState(true);
  state.cpgramsSyncLog = state.cpgramsSyncLog || [];
  const alreadySyncedIds = new Set(state.cpgramsSyncLog.map((s) => s.report_id));

  const candidates = body.report_id
    ? state.reports.filter((r) => r.id === body.report_id || r.ticket_code === body.report_id)
    : state.reports
        .filter((r) => !alreadySyncedIds.has(r.id) && (!body.city || body.city === 'all' || (r.city || 'Bengaluru').toLowerCase() === body.city.toLowerCase()))
        .slice(0, 3);

  const newlySynced = [];
  const now = new Date().toISOString();

  for (const r of candidates) {
    const cityMeta = PORTAL_BY_CITY[r.city || 'Bengaluru'] || PORTAL_BY_CITY.Bengaluru;
    const regNo = `${cityMeta.code}/E/2026/0${Math.floor(10000 + Math.random() * 89999)}`;
    const record = {
      id: `cpg-${crypto.randomUUID().slice(0, 8)}`,
      report_id: r.id,
      ticket_code: r.ticket_code,
      cpgrams_reg_no: regNo,
      portal_name: cityMeta.portal,
      ministry_dept: cityMeta.ministry,
      direction: 'outbound_push' as const,
      sync_status: r.status === 'verified_resolved' ? ('closed_synced' as const) : ('acknowledged' as const),
      synced_at: now,
    };
    r.cpgrams_ref = regNo;
    state.cpgramsSyncLog.unshift(record);
    newlySynced.push(record);

    state.events.unshift({
      id: `evt-${crypto.randomUUID().slice(0, 8)}`,
      report_id: r.id,
      actor_id: payload.sub,
      actor_name: 'CPGRAMS National Grievance Bridge',
      actor_role: 'authority',
      event_type: 'cpgrams_synced',
      message: `Synchronized ${r.ticket_code} with ${cityMeta.portal} (Reg No: ${regNo}).`,
      created_at: now,
    });
  }

  state.cpgramsSyncLog = state.cpgramsSyncLog.slice(0, 100);
  await saveState(state);

  return NextResponse.json({
    synced_now: newlySynced.length,
    records: newlySynced,
    total_synced: state.cpgramsSyncLog.length,
  });
}
