import {
  DomainError,
  parseGarmentForOutfit,
  parseProfileForOutfits,
  parseSuggestOutfitsRequest,
} from '../../../src/contracts/outfits/index.ts';
import { isRecord, parseCity, parseWeather, text } from '../../../src/contracts/weather/index.ts';
import { suggestOutfits as deterministicSuggestions } from '../../../src/features/outfits/suggest.ts';

const GARMENT_COLUMNS =
  'id,user_id,image_path,category,colors,seasons,style_tags,tryonable,status,archived';

function enc(value) {
  return encodeURIComponent(value);
}

function statusFor(error) {
  if (error instanceof DomainError) {
    if (['AUTH_REQUIRED', 'SESSION_EXPIRED'].includes(error.code)) return 401;
    if (['FORBIDDEN', 'ORIGIN_DENIED'].includes(error.code)) return 403;
    if (['INSUFFICIENT_WARDROBE', 'NOT_FOUND'].includes(error.code)) return 422;
    if (['INVALID_INPUT', 'INVALID_DATA'].includes(error.code)) return 400;
    if (error.code === 'QUOTA_EXCEEDED') return 429;
    if (error.code === 'CONFIGURATION') return 503;
  }
  return 502;
}

/**
 * Handler puro de suggest-outfits. No importa módulos internos de A/B/D:
 * el perfil y el armario llegan como filas RLS, el tiempo y la IA como puertos.
 */
export function createSuggestOutfitsHandler({
  url,
  publishableKey,
  allowedOrigins = [],
  ai,
  weather: weatherProvider,
  fetcher = fetch,
  fallback = deterministicSuggestions,
  aiTimeoutMs = 9000,
}) {
  const base = (url ?? '').replace(/\/$/, '');

  return async function handler(request) {
    const origin = request.headers.get('origin');
    const headers = {
      'Content-Type': 'application/json',
      Vary: 'Origin',
      'Cache-Control': 'no-store',
    };
    if (origin && allowedOrigins.includes(origin)) {
      headers['Access-Control-Allow-Origin'] = origin;
      headers['Access-Control-Allow-Headers'] =
        'authorization, apikey, content-type, x-client-info';
      headers['Access-Control-Allow-Methods'] = 'POST, OPTIONS';
    }
    const reply = (data, status = 200) =>
      new Response(JSON.stringify(data), { status, headers });

    if (origin && !allowedOrigins.includes(origin)) {
      return reply(
        {
          ok: false,
          error: { code: 'ORIGIN_DENIED', message: 'Origen no permitido.', retryable: false },
        },
        403,
      );
    }
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (request.method !== 'POST') {
      return reply(
        { ok: false, error: { code: 'METHOD', message: 'Método no permitido.', retryable: false } },
        405,
      );
    }

    try {
      if (!base || !publishableKey) {
        throw new DomainError('CONFIGURATION', 'El servicio todavía no está configurado.');
      }
      const token = request.headers.get('authorization') ?? '';
      if (!/^Bearer \S+$/.test(token)) {
        throw new DomainError('AUTH_REQUIRED', 'Inicia sesión para pedir propuestas.');
      }
      const parsed = parseSuggestOutfitsRequest(await request.json().catch(() => null));

      async function backend(path, options = {}) {
        const response = await fetcher(base + path, {
          ...options,
          headers: {
            apikey: publishableKey,
            Authorization: token,
            'Content-Type': 'application/json',
            ...(options.headers ?? {}),
          },
          signal: AbortSignal.timeout(15000),
        });
        if (!response.ok) {
          if (response.status === 401 || response.status === 403) {
            throw new DomainError('AUTH_REQUIRED', 'La sesión ha caducado o no tienes acceso.');
          }
          throw new DomainError(
            'SERVICE_UNAVAILABLE',
            'No se han podido cargar tus datos.',
            response.status >= 500,
          );
        }
        return response.status === 204 ? null : response.json();
      }

      const user = await backend('/auth/v1/user');
      const userId = text(user?.id, 'sesión', 100);

      const profileRows = await backend(
        '/rest/v1/profiles?select=user_id,style_tags,city&user_id=eq.' +
          enc(userId) +
          '&limit=1',
      );
      let profile = { userId, styleTags: [], city: null };
      if (Array.isArray(profileRows) && isRecord(profileRows[0])) {
        try {
          profile = parseProfileForOutfits(
            {
              userId,
              styleTags: profileRows[0].style_tags ?? [],
              city: profileRows[0].city ?? null,
            },
            userId,
          );
        } catch {
          // Un perfil incompleto no bloquea: seguimos solo con el armario.
        }
      }

      const rows = await backend(
        '/rest/v1/garments?select=' +
          GARMENT_COLUMNS +
          '&user_id=eq.' +
          enc(userId) +
          '&status=eq.ready&archived=eq.false&order=id.asc',
      );
      if (!Array.isArray(rows)) {
        throw new DomainError('INVALID_DATA', 'La respuesta del armario no es válida.');
      }
      const garments = [];
      for (const row of rows) {
        if (!isRecord(row)) continue;
        try {
          garments.push(
            parseGarmentForOutfit(
              {
                id: row.id,
                userId: row.user_id,
                imagePath: row.image_path ?? undefined,
                category: row.category,
                colors: row.colors ?? [],
                seasons: row.seasons ?? [],
                styleTags: row.style_tags ?? [],
                tryonable: row.tryonable,
                status: row.status,
                archived: row.archived === true,
              },
              userId,
            ),
          );
        } catch {
          // Una fila ajena o malformada se descarta; nunca entra en el prompt.
        }
      }
      if (garments.length === 0) {
        throw new DomainError(
          'INSUFFICIENT_WARDROBE',
          'Añade prendas a tu armario antes de generar propuestas.',
          false,
        );
      }

      const requestedCity = parsed.city ?? profile.city;
      let weather;
      let weatherUnavailable = false;
      if (requestedCity) {
        const city = parseCity(requestedCity);
        if (!weatherProvider?.getWeather) {
          weatherUnavailable = true;
        } else {
          try {
            weather = parseWeather(await weatherProvider.getWeather(city), city);
          } catch {
            weatherUnavailable = true;
            weather = undefined;
          }
        }
      }

      // M2 · tope de propuestas por usuaria en 24 h (20261228120000_c_suggest_quota.sql).
      // Solo se consume cupo cuando hay prendas válidas y se va a llamar a la IA. Si la RPC
      // todavía no está en el proyecto alojado o falla, se sigue sin tope (fail-open) para
      // no dejar a nadie sin propuestas por un problema de despliegue.
      async function quotaReached() {
        let response;
        try {
          response = await fetcher(base + '/rest/v1/rpc/c_suggest_quota', {
            method: 'POST',
            headers: {
              apikey: publishableKey,
              Authorization: token,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ p_user_id: userId }),
            signal: AbortSignal.timeout(15000),
          });
        } catch {
          return false;
        }
        if (response.ok) return false;
        const body = await response.json().catch(() => null);
        return typeof body?.message === 'string' && body.message.includes('QUOTA_EXCEEDED');
      }

      if (await quotaReached()) {
        throw new DomainError(
          'QUOTA_EXCEEDED',
          'Has llegado al límite de propuestas de hoy. Vuelve mañana.',
          false,
        );
      }

      const input = {
        garments,
        occasion: parsed.occasion,
        weather,
        profile,
        limit: parsed.limit ?? 3,
      };
      let timer;
      async function callAi() {
        try {
          return await Promise.race([
            ai.suggest(input),
            new Promise((_, reject) => {
              timer = setTimeout(
                () => reject(new DomainError('AI_TIMEOUT', 'La IA tardó demasiado.', true)),
                aiTimeoutMs,
              );
            }),
          ]);
        } finally {
          if (timer) clearTimeout(timer);
        }
      }

      let suggestions;
      let source = 'ai';
      let fallbackReason = null;
      try {
        suggestions = await callAi();
      } catch (error) {
        source = 'fallback';
        fallbackReason =
          error instanceof DomainError ? error.code : 'AI_UNAVAILABLE';
        suggestions = await fallback({
          garments,
          occasion: parsed.occasion,
          weather,
          limit: parsed.limit ?? 3,
        });
      }
      if (!Array.isArray(suggestions) || suggestions.length === 0) {
        throw new DomainError(
          'INSUFFICIENT_WARDROBE',
          'No hay suficientes prendas para formar tres looks.',
          false,
        );
      }

      return reply({
        ok: true,
        data: {
          occasion: parsed.occasion,
          limit: parsed.limit ?? 3,
          source,
          fallbackReason,
          weatherUnavailable,
          weather: weather ?? null,
          suggestions,
        },
      });
    } catch (error) {
      const failure =
        error instanceof DomainError
          ? { code: error.code, message: error.message, retryable: error.retryable }
          : { code: 'UNEXPECTED', message: 'No se han podido generar propuestas.', retryable: true };
      return reply({ ok: false, error: failure }, statusFor(error));
    }
  };
}
