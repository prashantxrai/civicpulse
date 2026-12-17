import { NextResponse } from 'next/server';
import { isGeminiEnabled } from '@/lib/server/ai';
import { detectHotspots } from '@/lib/server/gis';
import { loadState, stripEmbedding } from '@/lib/server/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const state = await loadState();
  const cleanReports = state.reports.map(stripEmbedding);

  const total = cleanReports.length;
  const resolved = cleanReports.filter((r) => r.status === 'verified_resolved');
  const open = cleanReports.filter((r) => r.status !== 'verified_resolved');
  const pendingVer = cleanReports.filter((r) => r.status === 'resolved_pending_verification');
  const urgentOpen = open.filter((r) => r.is_urgent || r.severity === 'critical');
  const unassigned = open.filter((r) => !r.assigned_worker_id);
  const avgUrgency =
    total > 0
      ? Number((cleanReports.reduce((s, r) => s + r.urgency_score, 0) / total).toFixed(1))
      : 0;
  const hotspots = detectHotspots(cleanReports);

  const catMap = new Map<string, { category: string; total: number; open: number; resolved: number }>();
  const sevMap = new Map<string, number>();
  const deptMap = new Map<string, { department: string; total: number; resolved: number; open: number }>();

  for (const r of cleanReports) {
    const c = catMap.get(r.category) || { category: r.category, total: 0, open: 0, resolved: 0 };
    c.total++;
    if (r.status === 'verified_resolved') c.resolved++;
    else c.open++;
    catMap.set(r.category, c);

    sevMap.set(r.severity, (sevMap.get(r.severity) || 0) + 1);

    const d = deptMap.get(r.department) || { department: r.department, total: 0, resolved: 0, open: 0 };
    d.total++;
    if (r.status === 'verified_resolved') d.resolved++;
    else d.open++;
    deptMap.set(r.department, d);
  }

  return NextResponse.json({
    summary: {
      total_reports: total,
      open_reports: open.length,
      verified_resolved: resolved.length,
      pending_verification: pendingVer.length,
      urgent_open: urgentOpen.length,
      unassigned_queue: unassigned.length,
      avg_urgency: avgUrgency,
      hotspot_count: hotspots.length,
      resolution_rate_pct: total > 0 ? Math.round((resolved.length / total) * 100) : 0,
    },
    by_category: [...catMap.values()].sort((a, b) => b.total - a.total),
    by_severity: [...sevMap.entries()].map(([severity, count]) => ({ severity, count })),
    by_department: [...deptMap.values()].sort((a, b) => b.total - a.total),
    hotspots,
    ai_engine: {
      reachable: true,
      gemini_vision_enabled: isGeminiEnabled(),
    },
  });
}
