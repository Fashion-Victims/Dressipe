// US-03 (#19): client of the `check-body-photo` Edge Function, plus the offline-demo double.
import { DomainError, parseBodyCheckResult } from '../../contracts/account/index.ts';
import type { BodyCheckResult } from '../../contracts/account/index.ts';
import type { BodyPhotoCheckPort, SessionSource } from '../../contracts/account/ports.ts';
import { isRecord } from './http.ts';

export type SupabaseBodyCheckOptions = {
  url: string;
  publishableKey: string;
  session: SessionSource;
  fetcher?: typeof fetch;
};

export function createSupabaseBodyCheck(options: SupabaseBodyCheckOptions): BodyPhotoCheckPort {
  const base = options.url.trim().replace(/\/$/, '');
  const fetcher = options.fetcher ?? fetch;
  return {
    async check(request) {
      const session = await options.session();
      if (!session?.accessToken) {
        throw new DomainError('SESSION_REQUIRED', 'Inicia sesión para continuar.');
      }
      let response: Response;
      try {
        response = await fetcher(base + '/functions/v1/check-body-photo', {
          method: 'POST',
          headers: {
            apikey: options.publishableKey,
            Authorization: 'Bearer ' + session.accessToken,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(request),
          signal: AbortSignal.timeout(40000),
        });
      } catch {
        throw new DomainError('NETWORK', 'La comprobación está tardando demasiado.', true);
      }
      const body: unknown = await response.json().catch(() => null);
      if (isRecord(body) && body.ok === true) return parseBodyCheckResult(body.data);
      const error = isRecord(body) && isRecord(body.error) ? body.error : {};
      throw new DomainError(
        typeof error.code === 'string' ? error.code : 'UNAVAILABLE',
        typeof error.message === 'string'
          ? error.message
          : 'No hemos podido comprobar la foto. Inténtalo de nuevo.',
        typeof error.retryable === 'boolean' ? error.retryable : response.status >= 500,
      );
    },
  };
}

/**
 * Offline demo: there is no vision model without Supabase, so the double cannot look at the
 * photo. It accepts by default; tests pass a fixed result or `fail` to cover every state.
 */
export function createFakeBodyCheck(
  options: { result?: BodyCheckResult; fail?: boolean } = {},
): BodyPhotoCheckPort {
  return {
    async check() {
      if (options.fail) {
        throw new DomainError('AI_UNAVAILABLE', 'No hemos podido comprobar la foto.', true);
      }
      return options.result ?? { accepted: true };
    },
  };
}
