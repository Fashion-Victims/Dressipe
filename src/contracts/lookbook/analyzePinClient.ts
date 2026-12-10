import { AnalyzePinError, parseAnalyzePinRequest, parseLookPieces } from './analyzePin.ts';
import type { AnalyzePinRequest, LookPiece } from './analyzePin.ts';

export type AnalyzePinSession = { accessToken: string };

export type AnalyzePinClientOptions = {
  url: string;
  publishableKey: string;
  session: AnalyzePinSession;
  fetcher?: typeof fetch;
  timeoutMs?: number;
};

function ensureHttps(base: string): string {
  let url: URL;
  try { url = new URL(base.trim()); }
  catch { throw new AnalyzePinError('CONFIGURATION', 'La conexión requiere una URL válida.'); }
  const local = url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname);
  if ((url.protocol !== 'https:' && !local) || url.username || url.password || url.search || url.hash) {
    throw new AnalyzePinError('CONFIGURATION', 'La conexión requiere HTTPS.');
  }
  return url.href.replace(/\/$/, '');
}

function failureCode(status: number): AnalyzePinError {
  if (status === 401 || status === 403) {
    return new AnalyzePinError('AUTH_REQUIRED', 'Tu sesión ha caducado. Vuelve a iniciar sesión.');
  }
  if (status === 413) {
    return new AnalyzePinError('IMAGE_TOO_LARGE', 'La imagen supera el límite de 6 MB.');
  }
  if (status === 429) {
    return new AnalyzePinError(
      'AI_BUSY',
      'El análisis está ocupado. Espera un momento e inténtalo de nuevo.',
      true,
    );
  }
  return new AnalyzePinError(
    'AI_UNAVAILABLE',
    'No hemos podido analizar la imagen. Inténtalo de nuevo.',
    status >= 500,
  );
}

export function createAnalyzePinClient(options: AnalyzePinClientOptions) {
  const { session, fetcher = fetch, timeoutMs = 35000 } = options;
  const base = ensureHttps(options.url);
  if (!options.publishableKey.trim()) {
    throw new AnalyzePinError('CONFIGURATION', 'Falta la clave pública de Supabase.');
  }
  if (!session.accessToken.trim()) {
    throw new AnalyzePinError('AUTH_REQUIRED', 'Inicia sesión para analizar un look.');
  }

  return {
    async analyze(request: AnalyzePinRequest): Promise<LookPiece[]> {
      const input = parseAnalyzePinRequest(request);
      let response: Response;
      try {
        response = await fetcher(base + '/functions/v1/analyze-pin', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            apikey: options.publishableKey,
            Authorization: 'Bearer ' + session.accessToken,
          },
          body: JSON.stringify(input),
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch {
        throw new AnalyzePinError(
          'NETWORK',
          'La conexión está tardando demasiado. Inténtalo de nuevo.',
          true,
        );
      }
      const body = await response.json().catch(() => null);
      if (!response.ok || !body || body.ok !== true) {
        const error = body && typeof body === 'object' ? body.error : null;
        if (error && typeof error.code === 'string') {
          throw new AnalyzePinError(
            error.code,
            typeof error.message === 'string' ? error.message : 'No se ha podido analizar.',
            error.retryable === true,
          );
        }
        if (!response.ok) throw failureCode(response.status);
        throw new AnalyzePinError('AI_UNAVAILABLE', 'No hemos podido analizar la imagen.', true);
      }
      return parseLookPieces(body.data?.pieces);
    },
  };
}
