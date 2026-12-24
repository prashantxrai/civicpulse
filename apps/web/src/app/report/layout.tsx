import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Report Civic Hazard — CivicPulse',
  description:
    'Upload street hazard evidence with Vision AI triage, automatic GeoJSON ward tagging, BOQ cost estimation, and pHash duplicate detection.',
};

export default function ReportLayout({ children }: { children: React.ReactNode }) {
  return children;
}
