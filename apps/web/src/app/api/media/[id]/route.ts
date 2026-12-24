import { NextRequest, NextResponse } from 'next/server';
import { readMediaFromPostgres } from '@/lib/server/pgStore';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SAFE_MEDIA_ID = /^img-[a-zA-Z0-9_-]{6,64}\.(jpg|png|webp|gif)$/;
const ALLOWED_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!SAFE_MEDIA_ID.test(id)) {
    return NextResponse.json({ error: 'Invalid media identifier' }, { status: 400 });
  }

  const record = await readMediaFromPostgres(id);
  if (!record || !ALLOWED_MIMES.has(record.mimeType)) {
    return NextResponse.json({ error: 'Media asset not found' }, { status: 404 });
  }

  return new NextResponse(new Uint8Array(record.data), {
    status: 200,
    headers: {
      'Content-Type': record.mimeType,
      'Content-Length': String(record.data.length),
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
}
