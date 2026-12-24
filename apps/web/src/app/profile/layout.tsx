import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Citizen Profile & Impact — CivicPulse',
  description:
    'Track your reported civic issues, verified repair confirmations, civic impact points, and saved municipal notification preferences.',
};

export default function ProfileLayout({ children }: { children: React.ReactNode }) {
  return children;
}
