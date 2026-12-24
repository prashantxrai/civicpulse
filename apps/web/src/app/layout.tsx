import type { Metadata, Viewport } from 'next';
import './globals.css';
import { CommandPalette } from '@/components/CommandPalette';
import { Navbar } from '@/components/Navbar';
import { PwaManager } from '@/components/PwaManager';
import { ScrollProgressPill } from '@/components/ScrollProgressPill';
import { SiteFooter } from '@/components/SiteFooter';
import { SmoothScroll } from '@/components/SmoothScroll';
import { AuthProvider } from '@/lib/auth';

export const metadata: Metadata = {
  title: 'CivicPulse — Municipal AI & Spatial GIS Command Platform by Prashant Rai, CSE Engineer',
  description:
    'Production municipal civic intelligence platform engineered by Prashant Rai, CSE Engineer — backed by Neon PostgreSQL, Vision AI triage, GeoJSON ward polygons, contractor escrow locks, and citizen-verified repairs.',
  authors: [{ name: 'Prashant Rai, CSE Engineer' }],
  creator: 'Prashant Rai, CSE Engineer',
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
  themeColor: '#150b04',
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
          href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=Montserrat:wght@600;700;800&family=Outfit:wght@400;500;600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen bg-[#150b04] text-white antialiased">
        <div className="spatial-backdrop" aria-hidden="true" />
        <ScrollProgressPill />
        <SmoothScroll />
        <PwaManager />
        <AuthProvider>
          <CommandPalette />
          <Navbar />
          <main>{children}</main>
          <SiteFooter />
        </AuthProvider>
      </body>
    </html>
  );
}
