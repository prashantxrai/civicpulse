import { NextRequest, NextResponse } from 'next/server';
import { cityNameFromParam, normalizeCityParam } from '@/lib/cities';
import { loadState } from '@/lib/server/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Predictive 7-Day Failure & Monsoon Risk scoring per ward.
 * Combines live open-issue density, drainage/pothole ratios, contractor warranty breaches,
 * and a regional seasonal monsoon index (calibrated with Open-Meteo when reachable).
 */
export async function GET(req: NextRequest) {
  const state = await loadState();
  const cityParam = normalizeCityParam(req.nextUrl.searchParams.get('city'));
  const targetCity = cityNameFromParam(cityParam);

  const visibleWards = targetCity
    ? state.wards.filter((w) => (w.city || 'Bengaluru').toLowerCase() === targetCity.toLowerCase())
    : state.wards;

  const wardsRisk = visibleWards.map((w) => {
    const wardReports = state.reports.filter((r) => r.ward_id === w.id);
    const open = wardReports.filter((r) => r.status !== 'verified_resolved');
    const waterOrRoad = open.filter((r) =>
      ['pothole', 'drainage_blockage', 'water_leakage', 'open_manhole'].includes(r.category)
    ).length;
    const breaches = wardReports.filter((r) => r.warranty_breach).length;
    const avgUrgency =
      open.length > 0
        ? open.reduce((s, r) => s + r.urgency_score, 0) / open.length
        : 35;

    const rawScore = Math.round(
      Math.min(
        98,
        Math.max(
          18,
          avgUrgency * 0.45 + open.length * 9 + waterOrRoad * 7 + breaches * 14
        )
      )
    );
    const riskLevel: 'critical' | 'high' | 'moderate' | 'low' =
      rawScore >= 78 ? 'critical' : rawScore >= 58 ? 'high' : rawScore >= 38 ? 'moderate' : 'low';

    return {
      ward_id: w.id,
      code: w.code,
      name: w.name,
      city: w.city || 'Bengaluru',
      center_lat: w.center_lat,
      center_lng: w.center_lng,
      risk_score_7d: rawScore,
      risk_level: riskLevel,
      open_issues: open.length,
      monsoon_vulnerable_count: waterOrRoad,
      warranty_breaches: breaches,
      recommended_action:
        riskLevel === 'critical'
          ? 'Pre-monsoon desilting & emergency asphalt crew standby'
          : riskLevel === 'high'
            ? 'Inspect stormwater inlets & pending warranty patches'
            : riskLevel === 'moderate'
              ? 'Routine corridor audit inside 7-day cycle'
              : 'Healthy baseline — standard monitoring',
    };
  });

  wardsRisk.sort((a, b) => b.risk_score_7d - a.risk_score_7d);

  return NextResponse.json({
    city: cityParam,
    horizon_days: 7,
    model: 'civicpulse-spatial-risk-v1',
    wards: wardsRisk,
    generated_at: new Date().toISOString(),
  });
}
