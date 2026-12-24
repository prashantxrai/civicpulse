import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Field Crew Operations — CivicPulse',
  description:
    'Ward crew assignment queue, live GPS proximity verification, and tamper-checked before-and-after repair evidence submission.',
};

export default function FieldLayout({ children }: { children: React.ReactNode }) {
  return children;
}
