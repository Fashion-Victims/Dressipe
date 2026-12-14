export const LOOK_CATEGORIES = [
  'top',
  'bottom',
  'dress',
  'outerwear',
  'shoes',
  'bag',
  'accessory',
] as const;

export type LookCategory = (typeof LOOK_CATEGORIES)[number];

export type LookPiece = {
  category: LookCategory;
  colors: string[];
  description: string;
};

export const MAX_LOOK_PIECES = 12;
export const MAX_INSPIRATION_IMAGE_BYTES = 6 * 1024 * 1024;
export const MAX_ANALYZE_PIN_BODY_BYTES = 8 * 1024 * 1024 + 64 * 1024;
export const ALLOWED_INSPIRATION_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

export class AnalyzePinError extends Error {
  code: string;
  retryable: boolean;
  constructor(code: string, message: string, retryable = false) {
    super(message);
    this.name = 'AnalyzePinError';
    this.code = code;
    this.retryable = retryable;
  }
}

export const FIXTURE_LOOK_PIECES: LookPiece[] = [
  { category: 'top', colors: ['blanco'], description: 'Camiseta blanca de corte relajado' },
  { category: 'bottom', colors: ['azul'], description: 'Pantalón azul de pierna recta' },
  { category: 'shoes', colors: ['blanco'], description: 'Zapatillas blancas sencillas' },
  { category: 'bag', colors: ['beige'], description: 'Bolso pequeño de tono arena' },
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function text(value: unknown, field: string, max = 300): string {
  if (typeof value !== 'string' || value.trim() === '' || value.length > max) {
    throw new AnalyzePinError('INVALID_INPUT', 'El campo ' + field + ' no es válido.');
  }
  return value.trim().replace(/\s+/g, ' ');
}

export function base64Bytes(value: string): number {
  const data = value.includes(',') ? value.slice(value.indexOf(',') + 1) : value;
  const compact = data.replace(/\s/g, '');
  const padding = (compact.match(/=+$/) ?? [''])[0].length;
  return Math.max(0, Math.floor(((compact.length - padding) * 3) / 4));
}

export function parseLookPieces(value: unknown): LookPiece[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_LOOK_PIECES) {
    throw new AnalyzePinError(
      'INVALID_AI_RESPONSE',
      'No hemos podido identificar las prendas del look.',
      true,
    );
  }
  try {
    return value.map((item) => {
      if (!isRecord(item)) {
        throw new AnalyzePinError(
          'INVALID_AI_RESPONSE',
          'La respuesta de visión no es válida.',
          true,
        );
      }
      const category = text(item.category, 'categoría', 30);
      if (!LOOK_CATEGORIES.includes(category as LookCategory)) {
        throw new AnalyzePinError('INVALID_AI_RESPONSE', 'Categoría desconocida en el look.', true);
      }
      if (!Array.isArray(item.colors)) {
        throw new AnalyzePinError('INVALID_AI_RESPONSE', 'Los colores no son válidos.', true);
      }
      const colors = [...new Set(item.colors.map((color) => text(color, 'color', 40)))];
      if (colors.length > 8) {
        throw new AnalyzePinError('INVALID_AI_RESPONSE', 'Demasiados colores en una prenda.', true);
      }
      return {
        category: category as LookCategory,
        colors,
        description: text(item.description, 'descripción', 300),
      };
    });
  } catch (error) {
    if (error instanceof AnalyzePinError && error.code === 'INVALID_AI_RESPONSE') throw error;
    throw new AnalyzePinError('INVALID_AI_RESPONSE', 'La respuesta de visión no es válida.', true);
  }
}

export type AnalyzePinImageInput = { base64: string; mimeType: string };
export type AnalyzePinRequest = { image: AnalyzePinImageInput } | { url: string };

function isPrivateHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (host === 'localhost' || host.endsWith('.local') || host === '::1' || host === '[::1]') {
    return true;
  }
  if (/^127\./.test(host) || /^10\./.test(host) || /^169\.254\./.test(host)) return true;
  if (/^192\.168\./.test(host)) return true;
  const match = host.match(/^172\.(\d+)\./);
  return Boolean(match && Number(match[1]) >= 16 && Number(match[1]) <= 31);
}

export function parseAnalyzePinRequest(value: unknown): AnalyzePinRequest {
  if (!isRecord(value)) {
    throw new AnalyzePinError('INVALID_INPUT', 'Faltan datos para analizar el look.');
  }
  const hasImage = value.image !== undefined;
  const hasUrl = value.url !== undefined;
  if (hasImage === hasUrl) {
    throw new AnalyzePinError('INVALID_INPUT', 'Envía una imagen o una URL HTTPS, pero no ambas.');
  }
  if (hasImage) {
    if (!isRecord(value.image)) {
      throw new AnalyzePinError('INVALID_INPUT', 'La imagen no es válida.');
    }
    if (typeof value.image.base64 !== 'string') {
      throw new AnalyzePinError('INVALID_IMAGE', 'Selecciona una imagen válida.');
    }
    if (value.image.base64.length > 8 * 1024 * 1024) {
      throw new AnalyzePinError('IMAGE_TOO_LARGE', 'La imagen supera el límite de 6 MB.');
    }
    const base64 = value.image.base64.trim();
    if (!base64 || base64.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) {
      throw new AnalyzePinError('INVALID_IMAGE', 'Selecciona una imagen JPG, PNG o WebP válida.');
    }
    const mimeType = text(value.image.mimeType, 'tipo de imagen', 60).toLowerCase();
    if (
      !ALLOWED_INSPIRATION_MIME_TYPES.includes(
        mimeType as (typeof ALLOWED_INSPIRATION_MIME_TYPES)[number],
      )
    ) {
      throw new AnalyzePinError('UNSUPPORTED_IMAGE', 'Usa una imagen JPG, PNG o WebP.');
    }
    if (base64Bytes(base64) > MAX_INSPIRATION_IMAGE_BYTES) {
      throw new AnalyzePinError('IMAGE_TOO_LARGE', 'La imagen supera el límite de 6 MB.');
    }
    return { image: { base64, mimeType } };
  }
  const rawUrl = text(value.url, 'URL', 2000);
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new AnalyzePinError('INVALID_INPUT', 'La URL no es válida.');
  }
  if (parsed.protocol !== 'https:') {
    throw new AnalyzePinError('FORBIDDEN_URL', 'Solo aceptamos enlaces HTTPS.');
  }
  if (parsed.username || parsed.password || isPrivateHost(parsed.hostname)) {
    throw new AnalyzePinError('FORBIDDEN_URL', 'Ese enlace no es válido para analizar.');
  }
  return { url: parsed.toString() };
}
