import { NextResponse } from 'next/server';
import { loadState } from '@/lib/server/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function escapeXml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export async function GET() {
  const base = (
    process.env.NEXT_PUBLIC_SITE_URL?.trim() || 'https://civicpulse-virid-six.vercel.app'
  ).replace(/\/+$/, '');
  const nowIso = new Date().toISOString();
  const staticPaths = [
    '',
    '/report',
    '/dashboard',
    '/field',
    '/contractors',
    '/onboarding',
    '/scorecard',
    '/telemetry',
    '/login',
  ];

  const state = await loadState();
  const reportPaths = state.reports.slice(0, 60).map((r) => `/reports/${r.id}`);
  const urls = [...staticPaths, ...reportPaths];

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (p, idx) => `  <url>
    <loc>${escapeXml(`${base}${p}`)}</loc>
    <lastmod>${nowIso}</lastmod>
    <changefreq>${p === '' || p === '/scorecard' ? 'hourly' : 'daily'}</changefreq>
    <priority>${idx === 0 ? '1.0' : p.startsWith('/reports/') ? '0.6' : '0.8'}</priority>
  </url>`
  )
  .join('\n')}
</urlset>`;

  return new NextResponse(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=300',
    },
  });
}
