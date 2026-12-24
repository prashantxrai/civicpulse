import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Ward Civic Scorecard — CivicPulse',
  description:
    'Public transparency ledger ranking municipal wards by resolution rate, median turnaround hours, warranty integrity, and citizen sign-offs.',
};

export default function ScorecardLayout({ children }: { children: React.ReactNode }) {
  return children;
}
