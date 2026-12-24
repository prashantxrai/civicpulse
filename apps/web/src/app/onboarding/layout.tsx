import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'City Onboarding & Plans — CivicPulse',
  description:
    'Zero-code GeoJSON ward boundary validation, municipal SaaS tier configurator, and live city tenant provisioning for Indian ULBs.',
};

export default function OnboardingLayout({ children }: { children: React.ReactNode }) {
  return children;
}
