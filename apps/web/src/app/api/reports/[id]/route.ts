import { NextRequest, NextResponse } from 'next/server';
import { loadState, stripEmbedding } from '@/lib/server/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const state = await loadState();
  const report = state.reports.find((r) => r.id === id || r.ticket_code === id);
  if (!report) {
    return NextResponse.json({ error: 'Report not found' }, { status: 404 });
  }
  const events = state.events
    .filter((e) => e.report_id === report.id)
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  return NextResponse.json({ report: stripEmbedding(report), events });
}
