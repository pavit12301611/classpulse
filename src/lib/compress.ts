/**
 * Magic-byte file type validator (client UX check; Storage bucket MIME limit is server law).
 * SVG uploads are strictly BANNED.
 */
export const ALLOWED_UPLOAD_MIMES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'text/plain',
] as const;

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB (matches Storage bucket limit)
export const TARGET_IMAGE_BYTES = 300 * 1024; // 300 KB compressed target

export type DetectedMime = (typeof ALLOWED_UPLOAD_MIMES)[number] | null;

export function detectMimeFromMagicBytes(bytes: Uint8Array): DetectedMime {
  if (bytes.length < 4) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  // PNG: 89 50 4E 47
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return 'image/png';
  }
  // PDF: 25 50 44 46 (%PDF)
  if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) {
    return 'application/pdf';
  }
  // WebP: RIFF....WEBP
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) {
    return 'image/webp';
  }

  // Reject XML / SVG / HTML payloads explicitly
  const head = new TextDecoder('utf-8', { fatal: false }).decode(bytes.slice(0, 256)).trimStart().toLowerCase();
  if (head.startsWith('<svg') || head.startsWith('<?xml') || head.includes('<svg') || head.startsWith('<!doctype html') || head.startsWith('<html') || head.startsWith('<script')) {
    return null;
  }

  // Allow plain UTF-8 text without null bytes
  const hasNull = bytes.slice(0, Math.min(bytes.length, 512)).some((b) => b === 0);
  if (!hasNull) {
    return 'text/plain';
  }
  return null;
}

export async function validateUploadFile(file: File): Promise<{ ok: true; mime: Exclude<DetectedMime, null> } | { ok: false; error: string }> {
  if (file.size > MAX_UPLOAD_BYTES) {
    return { ok: false, error: 'File must be 5 MB or smaller.' };
  }
  if (file.type === 'image/svg+xml' || file.name.toLowerCase().endsWith('.svg')) {
    return { ok: false, error: 'SVG files are not allowed for security.' };
  }
  const head = new Uint8Array(await file.slice(0, 512).arrayBuffer());
  const mime = detectMimeFromMagicBytes(head);
  if (!mime) {
    return { ok: false, error: 'Unsupported file type. Use JPG, PNG, WebP, PDF, or plain text.' };
  }
  return { ok: true, mime };
}

/**
 * Compresses an image file down toward <= 300 KB and optionally applies the
 * one-tap "Enhance" blackboard filter (high-contrast grayscale boost).
 */
export async function compressAndEnhanceImage(
  file: File,
  opts: { enhance?: boolean; maxDim?: number; targetBytes?: number } = {},
): Promise<Blob> {
  const maxDim = opts.maxDim ?? 1600;
  const targetBytes = opts.targetBytes ?? TARGET_IMAGE_BYTES;

  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    bitmap.close();
    throw new Error('Canvas unavailable');
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  if (opts.enhance) {
    const imgData = ctx.getImageData(0, 0, width, height);
    const d = imgData.data;
    // Find luminance percentiles for clean blackboard/paper stretch
    let minL = 255;
    let maxL = 0;
    for (let i = 0; i < d.length; i += 16) {
      const lum = 0.299 * (d[i] ?? 0) + 0.587 * (d[i + 1] ?? 0) + 0.114 * (d[i + 2] ?? 0);
      if (lum < minL) minL = lum;
      if (lum > maxL) maxL = lum;
    }
    const range = Math.max(30, maxL - minL);
    for (let i = 0; i < d.length; i += 4) {
      const lum = 0.299 * (d[i] ?? 0) + 0.587 * (d[i + 1] ?? 0) + 0.114 * (d[i + 2] ?? 0);
      let norm = (lum - minL) / range;
      // Gentle S-curve contrast for crisp chalk/pen legibility
      norm = Math.max(0, Math.min(1, (norm - 0.5) * 1.45 + 0.52));
      const v = Math.round(norm * 255);
      d[i] = v;
      d[i + 1] = v;
      d[i + 2] = v;
    }
    ctx.putImageData(imgData, 0, 0);
  }

  let quality = 0.82;
  let blob = await canvasToBlob(canvas, 'image/jpeg', quality);
  while (blob.size > targetBytes && quality > 0.36) {
    quality -= 0.12;
    blob = await canvasToBlob(canvas, 'image/jpeg', quality);
  }
  return blob;
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error('Image compression failed'));
      },
      mime,
      quality,
    );
  });
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Prepares an image strictly IN MEMORY as a compact color JPEG data URL for
 * one-time AI vision scanning (timetable / datesheet / syllabus / circular).
 * NEVER writes to storage, IndexedDB, localStorage, or Supabase.
 */
export async function prepareImageForAiOnce(
  file: File,
  opts: { maxDim?: number; targetBytes?: number } = {},
): Promise<{ ok: true; dataUrl: string; approxBytes: number; width: number; height: number } | { ok: false; error: string }> {
  const check = await validateUploadFile(file);
  if (!check.ok) return check;
  if (!check.mime.startsWith('image/')) {
    return { ok: false, error: 'Please pick a photo (JPG, PNG, or WebP) for AI scanning.' };
  }

  const maxDim = opts.maxDim ?? 2048;
  const targetBytes = opts.targetBytes ?? 900 * 1024;
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    bitmap.close();
    return { ok: false, error: 'Could not read image on this device.' };
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  let quality = 0.90;
  let blob = await canvasToBlob(canvas, 'image/jpeg', quality);
  while (blob.size > targetBytes && quality > 0.62) {
    quality -= 0.08;
    blob = await canvasToBlob(canvas, 'image/jpeg', quality);
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not prepare photo for AI.'));
    reader.readAsDataURL(blob);
  });

  // Release canvas backing memory immediately
  canvas.width = 0;
  canvas.height = 0;

  if (!/^data:image\/jpeg;base64,/.test(dataUrl)) {
    return { ok: false, error: 'Could not encode photo safely. Try a JPG or PNG image.' };
  }
  return { ok: true, dataUrl, approxBytes: blob.size, width, height };
}
