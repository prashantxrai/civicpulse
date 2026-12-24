import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Command Center — CivicPulse',
  description:
    'Municipal commissioner command view with live GIS DBSCAN clusters, SLA escalation timers, contractor dispatch, and escrow freeze controls.',
};

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return children;
}
