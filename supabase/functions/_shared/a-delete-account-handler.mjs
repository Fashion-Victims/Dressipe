// US-16.2 (#72): account deletion. Verifies the caller with the anon key, then uses the
// server-only service_role key to clear private storage, domain rows and the Auth user.
import { DomainError } from '../../../src/contracts/account/result.ts';

export const DELETE_ACCOUNT_BUCKETS = [
  'look-images',
  'inspiration-images',
  'garment-images',
  'tryon-images',
  'body-photos',
  'avatars',
];

/** Dependency-safe order. outfit_items/wear_event_items cascade from their parents. */
export const DELETE_ACCOUNT_TABLES = [
  'looks',
  'inspirations',
  'wear_events',
  'outfits',
  'garments',
  'profiles',
  'tryons',
];

const LIST_LIMIT = 100;
const DELETE_CHUNK = 100;
// Matches public.demo_user_id(); service_role must not bypass the demo's read-only policy.
const DEMO_USER_ID = '00000000-0000-4000-8000-000000000001';

const STATUS = { AUTH_REQUIRED: 401, ORIGIN_DENIED: 403, CONFIGURATION: 503 };

export function createDeleteAccountHandler({
  url,
  publishableKey,
  serviceRoleKey,
  allowedOrigins = [],
  fetcher = fetch,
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
    const reply = (data, status = 200) => new Response(JSON.stringify(data), { status, headers });
    const fail = (code, message, retryable, status) =>
      reply({ ok: false, error: { code, message, retryable } }, status);

    if (origin && !allowedOrigins.includes(origin)) {
      return fail('ORIGIN_DENIED', 'Origen no permitido.', false, 403);
    }
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (request.method !== 'POST') return fail('METHOD', 'Método no permitido.', false, 405);

    try {
      if (!base || !publishableKey || !serviceRoleKey) {
        throw new DomainError('CONFIGURATION', 'El servicio todavía no está configurado.');
      }
      const token = request.headers.get('authorization') ?? '';
      if (!/^Bearer \S+$/.test(token)) {
        throw new DomainError('AUTH_REQUIRED', 'Inicia sesión para borrar tu cuenta.');
      }

      const userResponse = await fetcher(base + '/auth/v1/user', {
        headers: { apikey: publishableKey, Authorization: token },
        signal: AbortSignal.timeout(15000),
      });
      if (!userResponse.ok) {
        throw new DomainError('AUTH_REQUIRED', 'La sesión ha caducado. Vuelve a entrar.');
      }
      const user = await userResponse.json().catch(() => null);
      const userId = typeof user?.id === 'string' ? user.id : '';
      if (!userId) throw new DomainError('AUTH_REQUIRED', 'La sesión no es válida.');
      if (userId === DEMO_USER_ID) {
        return fail('DEMO_READ_ONLY', 'La cuenta demo es de solo lectura.', false, 403);
      }

      const adminHeaders = {
        apikey: serviceRoleKey,
        Authorization: 'Bearer ' + serviceRoleKey,
        'Content-Type': 'application/json',
      };
      const prefix = userId + '/';

      async function listObjects(bucket) {
        const names = [];
        const folders = [prefix];
        for (const folder of folders) {
          for (let offset = 0; ; offset += LIST_LIMIT) {
            const response = await fetcher(base + '/storage/v1/object/list/' + bucket, {
              method: 'POST',
              headers: adminHeaders,
              body: JSON.stringify({
                prefix: folder,
                limit: LIST_LIMIT,
                offset,
                sortBy: { column: 'name', order: 'asc' },
              }),
              signal: AbortSignal.timeout(20000),
            });
            if (response.status === 404) return [];
            if (!response.ok) {
              throw new DomainError(
                'SERVICE_UNAVAILABLE',
                'No se han podido borrar tus imágenes. Inténtalo de nuevo.',
                true,
              );
            }
            const items = await response.json().catch(() => null);
            if (!Array.isArray(items)) {
              throw new DomainError('SERVICE_UNAVAILABLE', 'Respuesta de storage no válida.', true);
            }
            for (const item of items) {
              if (typeof item?.name === 'string' && item.name.length > 0) {
                if (item.name === '.' || item.name === '..' || item.name.includes('/')) {
                  throw new DomainError('SERVICE_UNAVAILABLE', 'Ruta de storage no válida.', true);
                }
                const path = folder + item.name;
                // Supabase represents virtual directories with null id/metadata.
                if (item.id === null && item.metadata === null) folders.push(path + '/');
                else names.push(path);
              }
            }
            if (items.length < LIST_LIMIT) break;
          }
        }
        return names;
      }

      // 1) Private storage first: if it fails, rows/Auth remain and the action can be retried.
      for (const bucket of DELETE_ACCOUNT_BUCKETS) {
        const names = await listObjects(bucket);
        for (let index = 0; index < names.length; index += DELETE_CHUNK) {
          const response = await fetcher(base + '/storage/v1/object/' + bucket, {
            method: 'DELETE',
            headers: adminHeaders,
            body: JSON.stringify({ prefixes: names.slice(index, index + DELETE_CHUNK) }),
            signal: AbortSignal.timeout(20000),
          });
          if (!response.ok && response.status !== 404) {
            throw new DomainError(
              'SERVICE_UNAVAILABLE',
              'No se han podido borrar tus imágenes. Inténtalo de nuevo.',
              true,
            );
          }
        }
      }

      // 2) Domain rows (service_role bypasses RLS). Missing optional tables are ignored.
      for (const table of DELETE_ACCOUNT_TABLES) {
        const response = await fetcher(
          base + '/rest/v1/' + table + '?user_id=eq.' + encodeURIComponent(userId),
          {
            method: 'DELETE',
            headers: { ...adminHeaders, Prefer: 'return=minimal' },
            signal: AbortSignal.timeout(20000),
          },
        );
        if (response.status === 404) continue;
        if (!response.ok) {
          throw new DomainError(
            'SERVICE_UNAVAILABLE',
            'No se han podido borrar tus datos. Inténtalo de nuevo.',
            true,
          );
        }
      }

      // 3) Auth user last; 404 means a previous attempt already deleted it.
      const authResponse = await fetcher(
        base + '/auth/v1/admin/users/' + encodeURIComponent(userId),
        {
          method: 'DELETE',
          headers: adminHeaders,
          signal: AbortSignal.timeout(20000),
        },
      );
      if (!authResponse.ok && authResponse.status !== 404) {
        if (authResponse.status === 401 || authResponse.status === 403) {
          throw new DomainError('CONFIGURATION', 'El borrado de cuenta no está configurado.');
        }
        throw new DomainError(
          'SERVICE_UNAVAILABLE',
          'No se ha podido cerrar tu cuenta. Inténtalo de nuevo.',
          true,
        );
      }

      return reply({ ok: true, data: { deleted: true } });
    } catch (error) {
      if (error instanceof DomainError) {
        return fail(error.code, error.message, error.retryable, STATUS[error.code] ?? 502);
      }
      return fail('SERVICE_UNAVAILABLE', 'No se ha podido borrar la cuenta.', true, 502);
    }
  };
}
