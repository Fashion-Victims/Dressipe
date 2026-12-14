import { DomainError } from '../../contracts/outfits/index.ts';
import { isRecord } from '../../contracts/weather/index.ts';

export type OutfitsHttpConfig = {
  url: string;
  publishableKey: string;
  fetcher?: typeof fetch;
  timeoutMs?: number;
};

export type OutfitsHttp = {
  base: string;
  request(
    path: string,
    init?: RequestInit & { token?: string; allow404?: boolean },
  ): Promise<{ status: number; body: unknown }>;
};

const DOMAIN_CODES = new Set([
  'AUTH_REQUIRED',
  'INVALID_INPUT',
  'INVALID_OUTFIT',
  'INVALID_GARMENTS',
  'IDEMPOTENCY_CONFLICT',
  'DEMO_READ_ONLY',
  'FORBIDDEN',
]);

function ensureHttps(url: string): string {
  const trimmed = url.trim().replace(/\/$/, '');
  if (!/^https:\/\//.test(trimmed) && !/^http:\/\/(127\.0\.0\.1|localhost):/.test(trimmed)) {
    throw new DomainError('CONFIGURATION', 'La conexión con Supabase requiere HTTPS.');
  }
  return trimmed;
}

function bodyMessage(body: unknown): string {
  if (!isRecord(body)) return '';
  for (const key of ['message', 'error_description', 'details']) {
    if (typeof body[key] === 'string') return body[key] as string;
  }
  return '';
}

function domainCode(body: unknown): string {
  if (!isRecord(body)) return '';
  for (const key of ['message', 'error_description', 'error_code', 'error', 'code']) {
    const value = body[key];
    if (typeof value === 'string') {
      const candidate = value.trim().toUpperCase();
      if (DOMAIN_CODES.has(candidate)) return candidate;
    }
  }
  return '';
}

function messageFor(code: string, fallback: string): string {
  switch (code) {
    case 'AUTH_REQUIRED':
      return 'Inicia sesión para continuar.';
    case 'INVALID_OUTFIT':
      return 'El outfit no existe o ya no tiene prendas disponibles.';
    case 'INVALID_GARMENTS':
      return 'Alguna prenda ya no está disponible.';
    case 'IDEMPOTENCY_CONFLICT':
      return 'Esta acción ya se registró con otros datos.';
    case 'DEMO_READ_ONLY':
      return 'La cuenta demo es de solo lectura.';
    case 'FORBIDDEN':
      return 'No tienes permiso para hacer esto.';
    default:
      return fallback;
  }
}

/**
 * Cliente HTTP mínimo propio de C. Evita importar módulos de otros dominios y
 * centraliza el mapeo de errores de Supabase/RPC.
 */
export function createOutfitsHttp(config: OutfitsHttpConfig): OutfitsHttp {
  const base = ensureHttps(config.url);
  if (!config.publishableKey?.trim()) {
    throw new DomainError('CONFIGURATION', 'Falta la clave pública de Supabase.');
  }
  const fetcher = config.fetcher ?? fetch;
  const timeoutMs = config.timeoutMs ?? 15000;

  return {
    base,
    async request(path, init = {}) {
      const { token, allow404, headers, ...rest } = init;
      let response: Response;
      try {
        response = await fetcher(base + path, {
          ...rest,
          headers: {
            apikey: config.publishableKey,
            Accept: 'application/json',
            ...(token ? { Authorization: 'Bearer ' + token } : {}),
            ...(headers as Record<string, string> | undefined),
          },
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch {
        throw new DomainError(
          'NETWORK',
          'La conexión está tardando demasiado. Inténtalo de nuevo.',
          true,
        );
      }
      const body = await response.json().catch(() => null);
      if (response.ok || (allow404 && response.status === 404)) {
        return { status: response.status, body };
      }
      const code = domainCode(body);
      const message = messageFor(code, bodyMessage(body));
      if (response.status === 401) {
        throw new DomainError('SESSION_EXPIRED', 'Tu sesión ha caducado. Vuelve a iniciar sesión.');
      }
      if (response.status === 403) {
        throw new DomainError('FORBIDDEN', messageFor('FORBIDDEN', message));
      }
      if (response.status === 404) {
        throw new DomainError('NOT_FOUND', 'No se ha encontrado.');
      }
      if (response.status === 409 || code === 'IDEMPOTENCY_CONFLICT') {
        throw new DomainError(
          code || 'CONFLICT',
          messageFor(code || 'IDEMPOTENCY_CONFLICT', message),
        );
      }
      if (response.status === 429) {
        throw new DomainError(
          code || 'RATE_LIMITED',
          message || 'Hay demasiadas solicitudes. Espera un momento.',
          true,
        );
      }
      if (response.status >= 400 && response.status < 500 && code) {
        throw new DomainError(code, message);
      }
      throw new DomainError(
        'UNAVAILABLE',
        message || 'El servicio no está disponible. Inténtalo de nuevo.',
        response.status >= 500,
      );
    },
  };
}
