import { NextRequest, NextResponse } from 'next/server';
import { extractBearerToken, verifyTokenActive } from '@/lib/server/auth';
import { loadState } from '@/lib/server/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const token = extractBearerToken(req);
  const payload = token ? await verifyTokenActive(token) : null;
  const includePii = payload?.role === 'authority';

  const state = await loadState();
  const wardById = new Map(state.wards.map((w) => [w.id, w.name]));
  const workers = state.users
    .filter((u) => u.role === 'field_worker')
    .map((u) => {
      const activeTasks = state.reports.filter(
        (r) =>
          r.assigned_worker_id === u.id &&
          !['verified_resolved', 'resolved_pending_verification'].includes(r.status)
      ).length;
      return {
        id: u.id,
        name: u.name,
        ...(includePii ? { email: u.email, phone: u.phone ?? null } : {}),
        department: u.department ?? null,
        ward_id: u.ward_id ?? null,
        ward_name: u.ward_id ? wardById.get(u.ward_id) || null : null,
        active_tasks: activeTasks,
      };
    });

  return NextResponse.json({ workers });
}
