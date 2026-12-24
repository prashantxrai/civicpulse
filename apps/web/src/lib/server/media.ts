import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { put } from '@vercel/blob';
import { isPostgresConfigured, saveMediaToPostgres } from './pgStore';

export const MAX_UPLOAD_BYTES = 4_200_000; // Stay safely under Vercel Serverless 4.5 MB request cap

export class UploadValidationError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export function detectImageType(buffer: Buffer): { mime: string; ext: string } | null {
  if (buffer.length < 12) return null;
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mime: 'image/jpeg', ext: 'jpg' };
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return { mime: 'image/png', ext: 'png' };
  }
  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { mime: 'image/webp', ext: 'webp' };
  }
  // GIF: GIF8
  if (buffer.subarray(0, 4).toString('ascii') === 'GIF8') {
    return { mime: 'image/gif', ext: 'gif' };
  }
  return null;
}

const POLYGLOT_PATTERNS = ['<script', '<?php', '<svg', 'javascript:', 'onerror=', 'onload='];

export function validateImageBuffer(buffer: Buffer): { mime: string; ext: string } {
  if (!buffer || buffer.length === 0) {
    throw new UploadValidationError('Uploaded image file is empty.');
  }
  if (buffer.length > MAX_UPLOAD_BYTES) {
    throw new UploadValidationError('Image exceeds 4.2 MB limit. Please upload a smaller image.', 413);
  }
  const detected = detectImageType(buffer);
  if (!detected) {
    throw new UploadValidationError(
      'Unsupported or corrupted file. Only valid JPEG, PNG, WebP, or GIF photos are accepted.'
    );
  }

  // Guard against crafted image polyglots embedding script/PHP/SVG payloads in comments or trailing bytes
  const headText = buffer.subarray(0, Math.min(buffer.length, 4096)).toString('latin1').toLowerCase();
  const tailText = buffer
    .subarray(Math.max(0, buffer.length - 4096))
    .toString('latin1')
    .toLowerCase();
  for (const sig of POLYGLOT_PATTERNS) {
    if (headText.includes(sig) || tailText.includes(sig)) {
      throw new UploadValidationError(
        'Security policy blocked embedded active script payload inside image file.'
      );
    }
  }

  return detected;
}

export async function saveUploadedPhoto(
  file: File,
  prefix: string,
  prevalidatedBuffer?: Buffer
): Promise<string> {
  const buffer = prevalidatedBuffer || Buffer.from(await file.arrayBuffer());
  const detected = validateImageBuffer(buffer);
  const safePrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16) || 'photo';
  const safeName = `img-${safePrefix}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${detected.ext}`;

  if (isPostgresConfigured()) {
    const storedInPg = await saveMediaToPostgres(safeName, detected.mime, buffer);
    if (storedInPg) {
      return `/api/media/${safeName}`;
    }
  }

  if (process.env.BLOB_READ_WRITE_TOKEN) {
    try {
      const blob = await put(`civicpulse/uploads/${safeName}`, buffer, {
        access: 'public',
        contentType: detected.mime,
        addRandomSuffix: false,
      });
      return blob.url;
    } catch (err) {
      console.warn(
        '[CivicPulse Media] Blob upload fallback activated:',
        err instanceof Error ? err.message : String(err)
      );
    }
  }

  try {
    const localDir = path.join(process.cwd(), 'public', 'uploads', 'live');
    await fs.mkdir(localDir, { recursive: true });
    await fs.writeFile(path.join(localDir, safeName), buffer);
    return `/uploads/live/${safeName}`;
  } catch {
    if (buffer.length <= 450_000) {
      return `data:${detected.mime};base64,${buffer.toString('base64')}`;
    }
    return prefix === 'after' ? '/uploads/seed/pothole_after.png' : '/uploads/seed/pothole_before.png';
  }
}
