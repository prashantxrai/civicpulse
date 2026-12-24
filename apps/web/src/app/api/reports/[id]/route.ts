import { NextRequest, NextResponse } from 'next/server';
import { estimateReportBoq } from '@/lib/server/boq';
import { computeAuditChain, inspectPhotoForensics } from '@/lib/server/forensics';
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

  const clean = stripEmbedding(report);
  const enriched = {
    ...clean,
    boq_estimate:
      clean.boq_estimate ||
      estimateReportBoq({
        category: clean.category,
        severity: clean.severity,
        urgency_score: clean.urgency_score,
        title: clean.title,
        description: clean.description,
      }),
    photo_forensics:
      clean.photo_forensics ||
      inspectPhotoForensics({
        buffer: null,
        captureChannel:
          clean.intake_channel === 'satellite_cv' || clean.intake_channel === 'iot_sensor'
            ? 'system_sensor'
            : 'seed_reference',
      }),
    after_photo_forensics:
      clean.after_image_url && !clean.after_photo_forensics
        ? inspectPhotoForensics({ buffer: null, captureChannel: 'live_camera' })
        : clean.after_photo_forensics || null,
    cpgrams_ref:
      clean.cpgrams_ref ||
      (state.cpgramsSyncLog || []).find((c) => c.report_id === clean.id)?.cpgrams_reg_no ||
      null,
  };

  const chain = computeAuditChain(state.events, report.id);

  return NextResponse.json({
    report: enriched,
    events: chain.events,
    audit_chain: {
      integrity_verified: chain.integrity_verified,
      chain_root_hash: chain.chain_root_hash,
    },
  });
}
