export const MAX_FILES = 4;
const MAX_BYTES = 10 * 1024 * 1024;
const MAX_IMAGE_EDGE = 2048;
/** Above this a PNG is almost certainly a photo, where JPEG is far smaller. */
const MAX_PNG_BYTES = 3 * 1024 * 1024;

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function fileProblem(file: File): string | null {
  if (file.size === 0) return `${file.name} is empty.`;
  if (file.size > MAX_BYTES) return `${file.name} is ${formatBytes(file.size)}. The limit is 10 MB.`;
  return null;
}

/**
 * Redraws photos at a sensible size. That also removes EXIF data, including where a photo was taken,
 * and turns formats like HEIC into ones every browser shows. GIFs pass through to keep their animation.
 * Whatever this browser cannot draw is sent as an ordinary file.
 */
export async function prepareFile(file: File): Promise<File> {
  if (!file.type.startsWith('image/') || file.type === 'image/gif' || file.type === 'image/svg+xml') return file;
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return file;
  }
  const scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const pen = canvas.getContext('2d')!;
  const encode = (type: string) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.85));

  pen.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  let blob = file.type === 'image/png' || file.type === 'image/webp' ? await encode('image/png') : null;
  if (!blob || blob.size > MAX_PNG_BYTES) {
    // JPEG has no transparency, so clear areas become white instead of black.
    pen.globalCompositeOperation = 'destination-over';
    pen.fillStyle = '#ffffff';
    pen.fillRect(0, 0, canvas.width, canvas.height);
    blob = await encode('image/jpeg');
  }
  if (!blob) throw new Error('This browser could not encode the image.');
  const extension = blob.type === 'image/png' ? '.png' : '.jpg';
  return new File([blob], file.name.replace(/\.[^.]*$/, '') + extension, { type: blob.type });
}
