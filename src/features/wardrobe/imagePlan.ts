import { DomainError } from '../../contracts/wardrobe/index.ts';

export const MAX_IMAGE_DIMENSION = 1600;

export type ResizePlan = { width?: number | null; height?: number | null } | null;

export function planResize(
  width?: number,
  height?: number,
  max: number = MAX_IMAGE_DIMENSION,
): ResizePlan {
  if (width === undefined || height === undefined) return null;
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    throw new DomainError('INVALID_IMAGE', 'Las dimensiones de la imagen no son válidas.');
  }
  if (max <= 0) throw new DomainError('INVALID_IMAGE', 'El tamaño máximo no es válido.');
  const longest = Math.max(width, height);
  if (longest <= max) return null;
  return width >= height ? { width: max, height: null } : { width: null, height: max };
}

export function base64Bytes(value: string | undefined): number {
  if (!value) return 0;
  const data = (value.includes(',') ? value.slice(value.indexOf(',') + 1) : value).replace(
    /\s/g,
    '',
  );
  const padding = (data.match(/=+$/) ?? [''])[0].length;
  const payload = data.length - padding;
  return Math.max(0, Math.floor((payload * 3) / 4));
}

/** Removes a `data:image/...;base64,` prefix and whitespace. */
export function stripDataUrl(value: string): string {
  return (value.includes(',') ? value.slice(value.indexOf(',') + 1) : value).replace(/\s/g, '');
}

const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Decodes base64 to bytes without `atob`, which older Hermes builds do not have. */
export function base64ToBytes(value: string): Uint8Array {
  const data = stripDataUrl(value).replace(/=+$/, '');
  if (/[^A-Za-z0-9+/]/.test(data) || data.length % 4 === 1) {
    throw new Error('Invalid base64');
  }
  const bytes = new Uint8Array(Math.floor((data.length * 3) / 4));
  let buffer = 0;
  let bits = 0;
  let index = 0;
  for (const char of data) {
    buffer = (buffer << 6) | BASE64_ALPHABET.indexOf(char);
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes[index++] = (buffer >> bits) & 0xff;
    }
  }
  return bytes;
}

/** JPEG files start with FF D8 FF; anything else (e.g. a «File not found» body) is not a photo. */
export function looksLikeJpeg(bytes: Uint8Array): boolean {
  return bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}
