import { NextRequest, NextResponse } from 'next/server';
import { cityNameFromParam, normalizeCityParam } from '@/lib/cities';
import { loadState } from '@/lib/server/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const state = await loadState();
  const cityParam = normalizeCityParam(req.nextUrl.searchParams.get('city'));
  const targetCity = cityNameFromParam(cityParam);

  const visibleWards = targetCity
    ? state.wards.filter((w) => (w.city || 'Bengaluru').toLowerCase() === targetCity.toLowerCase())
    : state.wards;

  const wards = visibleWards.map((w) => {
    const wardReports = state.reports.filter((r) => r.ward_id === w.id);
    const open = wardReports.filter((r) => r.status !== 'verified_resolved');
    const resolved = wardReports.filter((r) => r.status === 'verified_resolved');
    const urgent = open.filter((r) => r.is_urgent || r.severity === 'critical');
    const avgOpenUrgency =
      open.length > 0
        ? Number((open.reduce((s, r) => s + r.urgency_score, 0) / open.length).toFixed(1))
        : null;

    return {
      ...w,
      total_reports: wardReports.length,
      open_reports: open.length,
      resolved_reports: resolved.length,
      urgent_reports: urgent.length,
      avg_open_urgency: avgOpenUrgency,
    };
  });

  return NextResponse.json({ city: cityParam, wards });
}
