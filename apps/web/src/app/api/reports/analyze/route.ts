import { NextRequest, NextResponse } from 'next/server';
import { analyzeReportImage, computeImageEmbedding, findDuplicates } from '@/lib/server/ai';
import { findNearestWard } from '@/lib/server/gis';
import { UploadValidationError, validateImageBuffer } from '@/lib/server/media';
import { loadState } from '@/lib/server/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const form = await req.formData();
  const photo = form.get('image') || form.get('photo');
  const title = String(form.get('title') || '').trim();
  const description = `${title} ${String(form.get('description') || '').trim()}`.trim();
  const lat = Number(form.get('lat')) || 12.9784;
  const lng = Number(form.get('lng')) || 77.6408;

  let buffer: Buffer | null = null;
  let mimeType = 'image/jpeg';
  let filename = 'street.jpg';

  if (photo instanceof File && photo.size > 0) {
    buffer = Buffer.from(await photo.arrayBuffer());
    try {
      validateImageBuffer(buffer);
    } catch (err) {
      if (err instanceof UploadValidationError) {
        return NextResponse.json({ error: err.message }, { status: err.status });
      }
      throw err;
    }
    mimeType = photo.type || 'image/jpeg';
    filename = photo.name || 'street.jpg';
  }

  const state = await loadState();
  const analysis = await analyzeReportImage({ buffer, mimeType, filename, description });
  const embedding = computeImageEmbedding(buffer || Buffer.from(`${description}-${lat}-${lng}`));
  const duplicates = findDuplicates({
    lat,
    lng,
    category: analysis.category || 'pothole',
    embedding,
    reports: state.reports,
  });
  const ward = findNearestWard(lat, lng, state.wards);

  return NextResponse.json({
    analysis: { ...analysis, duplicates },
    duplicates,
    ward,
  });
}
