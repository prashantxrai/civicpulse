import type { Metadata } from 'next';
import { loadState } from '@/lib/server/store';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const state = await loadState();
  const report = state.reports.find((r) => r.id === id || r.ticket_code === id);
  const title = report
    ? `${report.ticket_code} · ${report.title} | CivicPulse`
    : `Civic Report ${id} | CivicPulse`;
  const description = report
    ? `${report.ward_name} (${report.city || 'Bengaluru'}) · Severity: ${report.severity.toUpperCase()} (${report.urgency_score}/100).`
    : 'Verified civic infrastructure report and audit timeline on CivicPulse.';
  const ogUrl = `/api/og?report_id=${encodeURIComponent(id)}`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      images: [{ url: ogUrl, width: 1200, height: 630 }],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [ogUrl],
    },
  };
}

export default function ReportDetailLayout({ children }: { children: React.ReactNode }) {
  return children;
}
