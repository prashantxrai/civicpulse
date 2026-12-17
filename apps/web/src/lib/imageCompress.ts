/**
 * Client-side canvas compressor so 5–12 MB phone camera photos fit comfortably
 * inside Vercel's 4.5 MB Serverless Function payload limit while keeping crisp clarity.
 */
export async function compressImageFile(
  file: File,
  maxDimension = 1600,
  targetMaxBytes = 1_500_000
): Promise<File> {
  if (typeof window === 'undefined' || !file.type.startsWith('image/')) {
    return file;
  }
  if (file.size <= targetMaxBytes && file.type !== 'image/heic') {
    return file;
  }

  try {
    const bitmap = await createImageBitmap(file);
    let { width, height } = bitmap;
    if (width > maxDimension || height > maxDimension) {
      const ratio = Math.min(maxDimension / width, maxDimension / height);
      width = Math.max(1, Math.round(width * ratio));
      height = Math.max(1, Math.round(height * ratio));
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      bitmap.close();
      return file;
    }
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();

    for (const quality of [0.85, 0.72, 0.58]) {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', quality)
      );
      if (blob && (blob.size <= targetMaxBytes || quality === 0.58)) {
        const cleanName = (file.name || 'capture').replace(/\.[^.]+$/, '') + '.jpg';
        return new File([blob], cleanName, { type: 'image/jpeg' });
      }
    }
    return file;
  } catch {
    return file;
  }
}
