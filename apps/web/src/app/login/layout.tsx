import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Sign In — CivicPulse',
  description:
    'Authenticate as Citizen, Field Engineer, or Municipal Commissioner to file issues, log crew repairs, or manage ward SLAs.',
};

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return children;
}
