import { DomainError, parseSaveLook } from '../../contracts/lookbook/index.ts';
import type { DomainDPort, Session, GarmentRef, InspirationRef, MatchResult, LookRef } from '../../contracts/lookbook/index.ts';

export function createRemoteDomainD(options: { url: string; publishableKey: string; session: Session; fetcher?: typeof fetch }): DomainDPort {
  const { url, publishableKey, session, fetcher = fetch } = options;
  const base = url.replace(/\/$/, '');
  if (!/^https:\/\//.test(base) && !/^http:\/\/(127\.0\.0\.1|localhost):/.test(base)) throw new DomainError('CONFIGURATION', 'La conexión requiere HTTPS.');
  async function call<T>(action: string, input: unknown): Promise<T> {
    let response: Response;
    try { response = await fetcher(base + '/functions/v1/domain-d', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: publishableKey, Authorization: 'Bearer ' + session.accessToken }, body: JSON.stringify({ action, input }), signal: AbortSignal.timeout(35000) }); }
    catch { throw new DomainError('NETWORK', 'La conexión está tardando demasiado. Inténtalo de nuevo.', true); }
    const body = await response.json().catch(() => null);
    if (!response.ok || !body?.ok) {
      // Supabase's gateway rejects invalid JWTs before our typed Edge handler runs.
      const needsSession = response.status === 401;
      throw new DomainError(
        body?.error?.code ?? (needsSession ? 'AUTH_REQUIRED' : 'UNAVAILABLE'),
        body?.error?.message ?? (needsSession ? 'Tu sesión ha caducado. Vuelve a iniciar sesión.' : 'No se ha podido completar la solicitud.'),
        body?.error?.retryable ?? response.status >= 500,
      );
    }
    return body.data as T;
  }
  return {
    mode: 'real', userId: session.userId,
    analyzeInspiration: (input) => call<InspirationRef>('analyze', input),
    getInspiration: (id) => call<InspirationRef>('inspiration', { id }),
    // The server reads the authenticated wardrobe; caller-supplied IDs never authorize access.
    matchInspiration: (inspiration: InspirationRef, _garments: GarmentRef[]) => call<MatchResult>('match', { id: inspiration.id }),
    saveLook: (request) => call<LookRef>('save', parseSaveLook(request, session.userId)),
    listLooks: () => call<LookRef[]>('list', {}),
    getLook: (id) => call<LookRef>('look', { id }),
    resolveAsset: (asset) => call<string>('asset', asset),
  };
}
