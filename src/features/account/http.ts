/** Minimal Supabase HTTP client shared by domain A adapters (account and try-on). */
import { DomainError } from '../../contracts/account/index.ts';

export type SupabaseConfig = {
  url: string;
  publishableKey: string;
  fetcher?: typeof fetch;
  timeoutMs?: number;
};

export type SupabaseHttp = {
  base: string;
  request(
    path: string,
    init?: RequestInit & { token?: string; allow404?: boolean },
  ): Promise<{ status: number; body: unknown }>;
  fetcher: typeof fetch;
};

export function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function ensureHttps(url: string): string {
  const trimmed = url.trim().replace(/\/$/, '');
  if (!/^https:\/\//.test(trimmed) && !/^http:\/\/(127\.0\.0\.1|localhost):/.test(trimmed)) {
    throw new DomainError('CONFIGURATION', 'La conexión con Supabase requiere HTTPS.');
  }
  return trimmed;
}

function errorCodeOf(body: unknown): string {
  if (!isRecord(body)) return '';
  // Our Edge Functions answer {ok:false, error:{code, message, retryable}}.
  if (isRecord(body.error) && typeof body.error.code === 'string') return body.error.code;
  for (const key of ['error_code', 'code', 'error']) {
    if (typeof body[key] === 'string') return body[key] as string;
  }
  return '';
}

export function createSupabaseHttp(config: SupabaseConfig): SupabaseHttp {
  const base = ensureHttps(config.url);
  if (!config.publishableKey?.trim()) {
    throw new DomainError('CONFIGURATION', 'Falta la clave pública de Supabase.');
  }
  const fetcher = config.fetcher ?? fetch;
  const timeoutMs = config.timeoutMs ?? 15000;

  return {
    base,
    fetcher,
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
      const code = errorCodeOf(body);
      const envelope = isRecord(body) && isRecord(body.error) ? body.error : body;
      const message =
        isRecord(envelope) && typeof envelope.message === 'string' ? envelope.message : '';
      if (response.status === 429 && code === 'QUOTA_EXCEEDED') {
        throw new DomainError(code, message || 'Has llegado al límite de pruebas virtuales.');
      }
      if (response.status >= 400 && response.status < 500 && /^[A-Z][A-Z_]+$/.test(code)) {
        // Domain codes from our Edge Functions (CONSENT_REQUIRED, GARMENT_NOT_TRYONABLE…).
        throw new DomainError(code, message || 'No se ha podido completar la acción.');
      }
      if (response.status === 401) {
        throw new DomainError('SESSION_EXPIRED', 'Tu sesión ha caducado. Vuelve a iniciar sesión.');
      }
      if (response.status === 403) {
        throw new DomainError('FORBIDDEN', 'No tienes permiso para hacer esto.');
      }
      if (response.status === 404) throw new DomainError('NOT_FOUND', 'No se ha encontrado.');
      if (response.status === 409) {
        throw new DomainError('CONFLICT', 'Esta acción ya se ha registrado con otros datos.');
      }
      if (response.status === 429) {
        throw new DomainError(
          'RATE_LIMITED',
          'Hay demasiadas solicitudes. Espera un momento.',
          true,
        );
      }
      if (response.status >= 400 && response.status < 500 && code) {
        // Provider codes (GoTrue: invalid_credentials, user_already_exists…) mapped by the caller.
        throw new DomainError(code, message || 'No se ha podido completar la acción.');
      }
      throw new DomainError(
        'UNAVAILABLE',
        'El servicio no está disponible. Inténtalo de nuevo.',
        response.status >= 500,
      );
    },
  };
}
