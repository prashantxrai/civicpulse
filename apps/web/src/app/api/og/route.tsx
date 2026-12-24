import { NextRequest } from 'next/server';
import { ImageResponse } from 'next/og';
import { loadState } from '@/lib/server/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const reportId = req.nextUrl.searchParams.get('report_id')?.trim();

  if (reportId) {
    const state = await loadState();
    const report = state.reports.find((r) => r.id === reportId || r.ticket_code === reportId);
    const ticketCode = report?.ticket_code || reportId;
    const title = report?.title || 'CivicPulse Incident Inspection';
    const subtitle = report
      ? `${report.ward_name} (${report.city || 'Bengaluru'}) · Severity: ${report.severity.toUpperCase()} · AI Urgency ${report.urgency_score}/100`
      : 'Live Civic Infrastructure Verification Record';

    return new ImageResponse(
      (
        <div
          style={{
            width: '100%',
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            padding: '60px',
            background: 'linear-gradient(135deg, #150b04 0%, #241106 100%)',
            color: '#ffffff',
            fontFamily: 'sans-serif',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ fontSize: '24px', fontWeight: 800, color: '#e8b48a' }}>
              CIVICPULSE · {ticketCode}
            </div>
            <div
              style={{
                padding: '8px 16px',
                borderRadius: '999px',
                background: 'rgba(48,209,88,0.16)',
                border: '1px solid rgba(48,209,88,0.45)',
                color: '#30d158',
                fontSize: '18px',
              }}
            >
              SHA-256 Audited Ticket
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
            <div style={{ fontSize: '50px', fontWeight: 800, lineHeight: 1.15 }}>
              {title.slice(0, 96)}
            </div>
            <div style={{ fontSize: '24px', color: 'rgba(255,255,255,0.78)' }}>{subtitle}</div>
          </div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              borderTop: '1px solid rgba(232,180,138,0.25)',
              paddingTop: '22px',
              fontSize: '20px',
              color: '#e8b48a',
            }}
          >
            <span>Department: {report?.department || 'Municipal Operations'}</span>
            <span>Status: {(report?.status || 'triaged').replace(/_/g, ' ').toUpperCase()}</span>
          </div>
        </div>
      ),
      { width: 1200, height: 630 }
    );
  }

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '64px',
          background: 'linear-gradient(135deg, #150b04 0%, #2a1406 60%, #100702 100%)',
          color: '#ffffff',
          fontFamily: 'sans-serif',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div
            style={{
              padding: '8px 18px',
              borderRadius: '999px',
              border: '1px solid rgba(232,180,138,0.45)',
              color: '#e8b48a',
              fontSize: '18px',
              fontWeight: 700,
              letterSpacing: '2px',
            }}
          >
            CIVICPULSE MUNICIPAL CLOUD
          </div>
          <div style={{ color: '#30d158', fontSize: '18px', fontWeight: 600 }}>
            Neon PostgreSQL + Vision AI + GeoJSON GIS
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <div style={{ fontSize: '64px', fontWeight: 800, lineHeight: 1.05 }}>
            Every Street Seen. Every Fix Verified.
          </div>
          <div style={{ fontSize: '26px', color: 'rgba(255,255,255,0.78)', maxWidth: '940px' }}>
            AI hazard triage, duplicate suppression, DBSCAN ward hotspots, contractor escrow enforcement &amp; citizen-verified closure across Bengaluru, Pune &amp; Indore.
          </div>
        </div>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            borderTop: '1px solid rgba(232,180,138,0.22)',
            paddingTop: '24px',
            fontSize: '20px',
            color: '#e8b48a',
          }}
        >
          <span>Engineered by Prashant Rai, CSE Engineer</span>
          <span>https://civicpulse-virid-six.vercel.app</span>
        </div>
      </div>
    ),
    { width: 1200, height: 630 }
  );
}
