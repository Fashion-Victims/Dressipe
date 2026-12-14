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
