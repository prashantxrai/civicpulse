import type { Metadata, Viewport } from 'next';
import './globals.css';
import { Navbar } from '@/components/Navbar';
import { PwaManager } from '@/components/PwaManager';
import { ScrollProgressPill } from '@/components/ScrollProgressPill';
import { SmoothScroll } from '@/components/SmoothScroll';
import { AuthProvider } from '@/lib/auth';

export const metadata: Metadata = {
  title: 'CivicPulse — Multi-City Civic Intelligence, GIS & AI Resolution',
  description:
    'Spatial civic governance platform uniting citizens, Vision AI triage, contractor accountability, and verified municipal repairs across Indian cities.',
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'CivicPulse',
  },
  icons: {
    icon: [
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
};

export const viewport: Viewport = {
  themeColor: '#060912',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=Instrument+Serif:ital@0;1&family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen bg-[#060912] text-white antialiased">
        <div className="spatial-backdrop" aria-hidden="true" />
        <div className="ms-grain" aria-hidden="true" />
        <ScrollProgressPill />
        <SmoothScroll />
        <PwaManager />
        <AuthProvider>
          <Navbar />
          <main>{children}</main>
        </AuthProvider>
      </body>
    </html>
  );
}
