import { NextRequest, NextResponse } from 'next/server';
import { CITIES, cityNameFromParam, normalizeCityParam } from '@/lib/cities';
import { detectHotspots } from '@/lib/server/gis';
import { loadState, stripEmbedding } from '@/lib/server/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Open Municipal Data API (read-only, zero PII, safe for RWAs, journalists & embeds).
 */
export async function GET(req: NextRequest) {
  const state = await loadState();
  const cityParam = normalizeCityParam(req.nextUrl.searchParams.get('city'));
  const targetCity = cityNameFromParam(cityParam);

  const cityReports = (targetCity
    ? state.reports.filter((r) => (r.city || 'Bengaluru').toLowerCase() === targetCity.toLowerCase())
    : state.reports
  ).map(stripEmbedding);

  const visibleWards = targetCity
    ? state.wards.filter((w) => (w.city || 'Bengaluru').toLowerCase() === targetCity.toLowerCase())
    : state.wards;

  const resolved = cityReports.filter((r) => r.status === 'verified_resolved').length;
  const open = cityReports.length - resolved;
  const hotspots = detectHotspots(cityReports);

  return NextResponse.json(
    {
      schema: 'civicpulse.open-data.v1',
      city: cityParam,
      cities_available: CITIES.map((c) => ({ id: c.id, name: c.name, authority: c.authority })),
      metrics: {
        total_reports: cityReports.length,
        open_reports: open,
        verified_resolved: resolved,
        resolution_rate_pct: cityReports.length > 0 ? Math.round((resolved / cityReports.length) * 100) : 0,
        active_hotspots: hotspots.length,
      },
      wards: visibleWards.map((w) => {
        const wr = cityReports.filter((r) => r.ward_id === w.id);
        const wRes = wr.filter((r) => r.status === 'verified_resolved').length;
        return {
          code: w.code,
          name: w.name,
          city: w.city || 'Bengaluru',
          zone: w.zone,
          total_reports: wr.length,
          open_reports: wr.length - wRes,
          verified_resolved: wRes,
        };
      }),
      generated_at: new Date().toISOString(),
    },
    {
      headers: {
        'Cache-Control': 'public, max-age=30',
        'Access-Control-Allow-Origin': '*',
      },
    }
  );
}
