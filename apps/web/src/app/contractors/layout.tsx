import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Contractors & Escrow — CivicPulse',
  description:
    'Municipal vendor SLA scorecards, 90-day warranty breach tracking, held escrow payouts, and automated contractor dispute arbitration.',
};

export default function ContractorsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
