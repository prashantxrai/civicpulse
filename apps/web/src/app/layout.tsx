import type { Metadata, Viewport } from 'next';
import { Analytics } from '@vercel/analytics/next';
import './globals.css';
import { CommandPalette } from '@/components/CommandPalette';
import { Navbar } from '@/components/Navbar';
import { PwaManager } from '@/components/PwaManager';
import { ScrollProgressPill } from '@/components/ScrollProgressPill';
import { SiteFooter } from '@/components/SiteFooter';
import { SmoothScroll } from '@/components/SmoothScroll';
import { AuthProvider } from '@/lib/auth';
import { I18nProvider } from '@/lib/i18n';

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL?.trim() || 'https://civicpulse-virid-six.vercel.app'
  ),
  title: 'CivicPulse — Municipal AI & Spatial Digital Twin Platform by Prashant Rai, CSE Engineer',
  description:
    'Production municipal civic intelligence platform engineered by Prashant Rai, CSE Engineer — backed by Neon PostgreSQL, Vision AI triage, GeoJSON ward polygons, contractor escrow locks, and citizen-verified repairs.',
  openGraph: {
    title: 'CivicPulse — Municipal AI & Spatial Digital Twin Platform',
    description:
      'Every street seen. Every fix verified. Neon PostgreSQL, Vision AI triage, DBSCAN spatial GIS, contractor escrow & citizen verification.',
    images: [{ url: '/api/og', width: 1200, height: 630 }],
  },
  twitter: {
    card: 'summary_large_image',
    images: ['/api/og'],
  },
  authors: [{ name: 'Prashant Rai, CSE Engineer' }],
  creator: 'Prashant Rai, CSE Engineer',
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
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
  themeColor: '#f4f7f6',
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
          href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700&family=Space+Grotesk:wght@600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen bg-[#f4f7f6] text-slate-900 antialiased">
        <div className="spatial-backdrop" aria-hidden="true" />
        <ScrollProgressPill />
        <SmoothScroll />
        <PwaManager />
        <I18nProvider>
          <AuthProvider>
            <CommandPalette />
            <Navbar />
            <main>{children}</main>
            <SiteFooter />
          </AuthProvider>
        </I18nProvider>
        <Analytics />
      </body>
    </html>
  );
}
