import type { AccountPort, Session } from '../contracts/account/index.ts';
import { DomainError } from '../contracts/lookbook/index.ts';
import { createSupabaseWardrobe } from '../features/wardrobe/api.ts';
import { createSupabaseOutfits } from '../features/outfits/api.ts';
import { createRemoteDomainD } from '../features/lookbook/api.ts';

/** Reads only A's persisted session shape; never logs or copies refresh tokens to domains. */
export function storedDomainSession(raw: string | null): Session | null {
  try {
    const value = raw ? JSON.parse(raw) : null;
    if (
      !value ||
      typeof value.userId !== 'string' ||
      !value.userId.trim() ||
      typeof value.accessToken !== 'string' ||
      !value.accessToken.trim() ||
      typeof value.email !== 'string'
    )
      return null;
    return {
      userId: value.userId,
      accessToken: value.accessToken,
      email: value.email,
      isDemo: value.isDemo === true,
    };
  } catch {
    return null;
  }
}

/** Composition at the app boundary: B/C/D keep their independent public adapters. */
export function createLiveDomains(options: {
  url: string;
  publishableKey: string;
  session: Session;
  account: Pick<AccountPort, 'getSession'>;
  fetcher?: typeof fetch;
}) {
  const { session, account, fetcher = fetch } = options;
  const publicSession = { userId: session.userId, accessToken: session.accessToken };
  const currentSession = async () => {
    const current = await account.getSession();
    if (!current || current.userId !== session.userId || !current.accessToken) {
      throw new DomainError('SESSION_REQUIRED', 'Inicia sesión para continuar.');
    }
    return { userId: current.userId, accessToken: current.accessToken };
  };
  // A refreshes before every request. Old screens cannot act as a different account.
  const authenticatedFetch: typeof fetch = async (input, init) => {
    const current = await currentSession();
    const headers = new Headers(init?.headers);
    headers.set('Authorization', 'Bearer ' + current.accessToken);
    return fetcher(input, { ...init, headers });
  };
  const config = {
    url: options.url,
    publishableKey: options.publishableKey,
    session: publicSession,
    fetcher: authenticatedFetch,
  };
  const wardrobe = createSupabaseWardrobe(config);
  const outfits = createSupabaseOutfits({ ...config, session: currentSession });
  return {
    session: publicSession,
    fetcher: authenticatedFetch,
    runtime: {
      domain: createRemoteDomainD(config),
      wardrobe,
      outfits: {
        async saveOutfit(draft: import('../contracts/lookbook/index.ts').OutfitDraft) {
          if (draft.userId !== session.userId)
            throw new DomainError('FORBIDDEN', 'El outfit no pertenece a tu cuenta.');
          // D's v1 draft includes identity/count; C derives both on the server.
          return outfits.saveOutfit({
            garmentIds: draft.garmentIds,
            occasion: draft.occasion,
            explanation: draft.explanation,
          });
        },
      },
    },
  };
}
