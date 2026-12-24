import { NextRequest, NextResponse } from 'next/server';
import { buildRtiDossierText, computeAuditChain } from '@/lib/server/forensics';
import { loadState, stripEmbedding } from '@/lib/server/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const state = await loadState();
  const reportParam = req.nextUrl.searchParams.get('report_id')?.trim() || null;
  const format = req.nextUrl.searchParams.get('format')?.trim().toLowerCase();

  let matchedReport = null;
  let reportIdFilter: string | null = null;
  if (reportParam) {
    const found = state.reports.find((r) => r.id === reportParam || r.ticket_code === reportParam);
    if (found) {
      matchedReport = stripEmbedding(found);
      reportIdFilter = found.id;
    } else {
      reportIdFilter = reportParam;
    }
  }

  const chain = computeAuditChain(state.events, reportIdFilter);
  const rawLimit = Number(req.nextUrl.searchParams.get('limit') || 60);
  const rawOffset = Number(req.nextUrl.searchParams.get('offset') || 0);
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(200, Math.floor(rawLimit)) : 60;
  const offset = Number.isFinite(rawOffset) && rawOffset >= 0 ? Math.floor(rawOffset) : 0;

  if (format === 'rti') {
    const dossier = buildRtiDossierText({
      state,
      chain,
      report: matchedReport,
    });
    const filename = matchedReport
      ? `CivicPulse-RTI-${matchedReport.ticket_code}.txt`
      : 'CivicPulse-RTI-Audit-Ledger.txt';
    return new NextResponse(dossier, {
      status: 200,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    });
  }

  return NextResponse.json({
    algorithm: 'sha-256-sequential-chain',
    rti_section: 'RTI Act 2005 · Section 4(1)(b) Proactive Disclosure',
    integrity_verified: chain.integrity_verified,
    genesis_hash: chain.genesis_hash,
    chain_root_hash: chain.chain_root_hash,
    total_events: chain.total_events,
    pagination: {
      total: chain.events.length,
      offset,
      limit,
      has_more: offset + limit < chain.events.length,
    },
    events: chain.events.slice(offset, offset + limit),
  });
}
