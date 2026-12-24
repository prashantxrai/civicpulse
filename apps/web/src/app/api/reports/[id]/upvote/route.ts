import { NextRequest, NextResponse } from 'next/server';
import { extractBearerToken, verifyTokenActive } from '@/lib/server/auth';
import { checkRateLimitDistributed, getClientIp } from '@/lib/server/rateLimit';
import { loadState, saveState, stripEmbedding } from '@/lib/server/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const rl = await checkRateLimitDistributed({
    key: `upvote:${getClientIp(req)}`,
    limit: 30,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many upvote requests. Try again shortly.' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const token = extractBearerToken(req);
  const payload = token ? await verifyTokenActive(token) : null;
  if (!payload) {
    return NextResponse.json({ error: 'Sign in required to upvote' }, { status: 401 });
  }

  const { id } = await context.params;
  const state = await loadState(true);
  const report = state.reports.find((r) => r.id === id);
  if (!report) {
    return NextResponse.json({ error: 'Report not found' }, { status: 404 });
  }

  const voters = state.upvotes[report.id] || [];
  if (!voters.includes(payload.sub)) {
    voters.push(payload.sub);
    state.upvotes[report.id] = voters.slice(-500);
    report.upvotes += 1;
    report.urgency_score = Math.min(99, Number((report.urgency_score + 0.4).toFixed(1)));
    report.updated_at = new Date().toISOString();
    await saveState(state);
  }

  return NextResponse.json({ report: stripEmbedding(report) });
}
