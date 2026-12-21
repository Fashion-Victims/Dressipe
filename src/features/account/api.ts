import {
  AccountError,
  normalizeEmail,
  validateCredentials,
  validateSignUp,
} from '../../contracts/account/index.ts';
import type {
  AccountPort,
  CityRef,
  ConsentRef,
  Credentials,
  ProfileRef,
  Session,
  SignUpOutcome,
} from '../../contracts/account/index.ts';
import type { SessionStore } from './sessionStoreCore.ts';

export const SESSION_KEY = 'dressipe:account:session';

/** Read-only demo account created by supabase/seed.sql (RLS blocks its writes). */
export const LIVE_DEMO_CREDENTIALS: Credentials = {
  email: 'demo@dressipe.local',
  password: 'dressipe-demo',
};

export type SupabaseAccountOptions = {
  url: string;
  publishableKey: string;
  sessionStore: SessionStore;
  /** Defaults to the seeded demo account; override it for a hosted project. */
  demoCredentials?: Credentials;
  fetcher?: typeof fetch;
  timeoutMs?: number;
  now?: () => number;
};

type PersistedSession = {
  userId: string;
  email: string;
  accessToken: string;
  refreshToken?: string;
  expiresAt?: number;
  isDemo?: boolean;
};

function ensureHttps(base: string): string {
  const trimmed = base.replace(/\/$/, '');
  if (!/^https:\/\//.test(trimmed) && !/^http:\/\/(127\.0\.0\.1|localhost):/.test(trimmed)) {
    throw new AccountError('UNAVAILABLE', 'La conexión con Supabase requiere HTTPS.');
  }
  return trimmed;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function textList(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}

function mapCity(value: unknown): CityRef | null {
  if (!isRecord(value)) return null;
  if (
    typeof value.name !== 'string' ||
    typeof value.latitude !== 'number' ||
    typeof value.longitude !== 'number'
  ) {
    return null;
  }
  const city: CityRef = { name: value.name, latitude: value.latitude, longitude: value.longitude };
  if (typeof value.countryCode === 'string') city.countryCode = value.countryCode;
  return city;
}

function mapConsent(value: unknown): ConsentRef | null {
  if (!isRecord(value)) return null;
  if (
    typeof value.acceptedAt !== 'string' ||
    typeof value.version !== 'string' ||
    typeof value.adultConfirmed !== 'boolean'
  ) {
    return null;
  }
  return {
    acceptedAt: value.acceptedAt,
    version: value.version,
    adultConfirmed: value.adultConfirmed,
  };
}

function mapProfile(row: unknown): ProfileRef | null {
  if (!isRecord(row) || typeof row.id !== 'string' || typeof row.user_id !== 'string') return null;
  return {
    id: row.id,
    userId: row.user_id,
    styleTags: textList(row.style_tags),
    favoriteColors: textList(row.favorite_colors),
    city: mapCity(row.city),
    bodyPhotoPath: typeof row.body_photo_path === 'string' ? row.body_photo_path : null,
    consent: mapConsent(row.consent),
  };
}

export function createSupabaseAccount(options: SupabaseAccountOptions): AccountPort {
  const {
    sessionStore,
    demoCredentials = LIVE_DEMO_CREDENTIALS,
    fetcher = fetch,
    timeoutMs = 20000,
    now = Date.now,
  } = options;
  const base = ensureHttps(options.url);
  if (!options.publishableKey.trim()) {
    throw new AccountError('UNAVAILABLE', 'Falta la clave pública de Supabase.');
  }

  const headers = {
    apikey: options.publishableKey,
    'Content-Type': 'application/json',
  };

  async function send(path: string, init: RequestInit, token?: string): Promise<Response> {
    try {
      return await fetcher(base + path, {
        ...init,
        headers: {
          ...headers,
          ...(token ? { Authorization: 'Bearer ' + token } : {}),
          ...(init.headers as Record<string, string> | undefined),
        },
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch {
      throw new AccountError(
        'NETWORK',
        'La conexión está tardando demasiado. Inténtalo de nuevo.',
        true,
      );
    }
  }

  function sessionFromToken(body: unknown, isDemo = false): Session {
    if (
      !isRecord(body) ||
      typeof body.access_token !== 'string' ||
      !isRecord(body.user) ||
      typeof body.user.id !== 'string' ||
      typeof body.user.email !== 'string'
    ) {
      throw new AccountError('UNAVAILABLE', 'La respuesta de sesión no es válida.', true);
    }
    const session: Session = {
      userId: body.user.id,
      email: body.user.email,
      accessToken: body.access_token,
      isDemo,
    };
    if (typeof body.refresh_token === 'string') session.refreshToken = body.refresh_token;
    if (typeof body.expires_in === 'number') session.expiresAt = now() + body.expires_in * 1000;
    return session;
  }

  async function persist(session: Session) {
    const stored: PersistedSession = {
      userId: session.userId,
      email: session.email,
      accessToken: session.accessToken,
      isDemo: session.isDemo,
      ...(session.refreshToken ? { refreshToken: session.refreshToken } : {}),
      ...(session.expiresAt ? { expiresAt: session.expiresAt } : {}),
    };
    await sessionStore.setItem(SESSION_KEY, JSON.stringify(stored));
  }

  async function readStored(): Promise<PersistedSession | null> {
    const raw = await sessionStore.getItem(SESSION_KEY);
    if (!raw) return null;
    try {
      const value = JSON.parse(raw);
      if (
        !isRecord(value) ||
        typeof value.userId !== 'string' ||
        typeof value.email !== 'string' ||
        typeof value.accessToken !== 'string'
      ) {
        return null;
      }
      return value as PersistedSession;
    } catch {
      return null;
    }
  }

  function toSession(stored: PersistedSession): Session {
    const session: Session = {
      userId: stored.userId,
      email: stored.email,
      accessToken: stored.accessToken,
      isDemo: stored.isDemo === true,
    };
    if (stored.refreshToken) session.refreshToken = stored.refreshToken;
    if (stored.expiresAt) session.expiresAt = stored.expiresAt;
    return session;
  }

  async function refresh(stored: PersistedSession): Promise<Session | null> {
    if (!stored.refreshToken) {
      await sessionStore.removeItem(SESSION_KEY);
      return null;
    }
    const response = await send('/auth/v1/token?grant_type=refresh_token', {
      method: 'POST',
      body: JSON.stringify({ refresh_token: stored.refreshToken }),
    });
    if (!response.ok) {
      if (response.status === 400 || response.status === 401) {
        const current = await readStored();
        if (current?.userId === stored.userId && current?.refreshToken === stored.refreshToken) {
          await sessionStore.removeItem(SESSION_KEY);
        }
        return null;
      }
      throw new AccountError('UNAVAILABLE', 'No hemos podido renovar la sesión.', true);
    }
    const session = sessionFromToken(
      await response.json().catch(() => null),
      stored.isDemo === true,
    );
    const current = await readStored();
    if (current?.userId !== stored.userId || current?.refreshToken !== stored.refreshToken) {
      // A late refresh must not restore a signed-out or replaced account.
      return null;
    }
    await persist(session);
    return session;
  }

  let refreshing: { token: string | undefined; promise: Promise<Session | null> } | undefined;

  const port: AccountPort = {
    async signIn(credentials: Credentials) {
      const valid = validateCredentials(credentials);
      const response = await send('/auth/v1/token?grant_type=password', {
        method: 'POST',
        body: JSON.stringify({ email: valid.email, password: valid.password }),
      });
      if (!response.ok) {
        if (response.status === 400 || response.status === 401 || response.status === 403) {
          throw new AccountError('INVALID_CREDENTIALS', 'Email o contraseña incorrectos.');
        }
        throw new AccountError(
          response.status === 429 ? 'UNAVAILABLE' : 'UNAVAILABLE',
          response.status === 429
            ? 'Demasiados intentos. Espera un momento.'
            : 'No hemos podido iniciar sesión.',
          response.status === 429 || response.status >= 500,
        );
      }
      const session = sessionFromToken(await response.json().catch(() => null));
      await persist(session);
      return session;
    },

    async signUp(credentials: Credentials): Promise<SignUpOutcome> {
      const valid = validateSignUp(credentials);
      // The name travels as user metadata; handle_new_user() copies it into profiles.display_name.
      const response = await send('/auth/v1/signup', {
        method: 'POST',
        body: JSON.stringify({
          email: valid.email,
          password: valid.password,
          data: { display_name: valid.displayName },
        }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        const message =
          isRecord(body) && typeof body.msg === 'string'
            ? body.msg
            : isRecord(body) && typeof body.message === 'string'
              ? body.message
              : '';
        if (/already|registered|exists/i.test(message)) {
          throw new AccountError('EMAIL_IN_USE', 'Ese email ya tiene una cuenta.');
        }
        throw new AccountError(
          'UNAVAILABLE',
          'No hemos podido crear la cuenta. Inténtalo de nuevo.',
          response.status >= 500 || response.status === 429,
        );
      }
      const body = await response.json().catch(() => null);
      if (isRecord(body) && typeof body.access_token === 'string') {
        const session = sessionFromToken(body);
        await persist(session);
        return { status: 'session', session };
      }
      const email =
        isRecord(body) && isRecord(body.user) && typeof body.user.email === 'string'
          ? normalizeEmail(body.user.email)
          : valid.email;
      return { status: 'confirmation_required', email };
    },

    async signInDemo() {
      const session = await port.signIn(demoCredentials);
      const demo: Session = { ...session, isDemo: true };
      await persist(demo);
      return demo;
    },

    async signOut() {
      const stored = await readStored();
      if (stored) {
        try {
          await send('/auth/v1/logout', { method: 'POST' }, stored.accessToken);
        } catch {
          // Local sign-out must work even when the network is unavailable.
        }
      }
      await sessionStore.removeItem(SESSION_KEY);
    },

    async getSession() {
      const stored = await readStored();
      if (!stored) return null;
      if (stored.expiresAt && stored.expiresAt - now() < 30_000) {
        if (refreshing && refreshing.token === stored.refreshToken) return refreshing.promise;
        const pending = { token: stored.refreshToken, promise: refresh(stored) };
        refreshing = pending;
        try {
          return await pending.promise;
        } finally {
          if (refreshing === pending) refreshing = undefined;
        }
      }
      return toSession(stored);
    },

    async getProfile() {
      const session = await port.getSession();
      if (!session) return null;
      const response = await send(
        '/rest/v1/profiles?id=eq.' +
          encodeURIComponent(session.userId) +
          '&select=id,user_id,style_tags,favorite_colors,city,body_photo_path,consent',
        { method: 'GET' },
        session.accessToken,
      );
      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          throw new AccountError(
            'AUTH_REQUIRED',
            'Tu sesión ha caducado. Vuelve a iniciar sesión.',
          );
        }
        throw new AccountError('UNAVAILABLE', 'No hemos podido cargar tu perfil.', true);
      }
      const rows = await response.json().catch(() => null);
      if (!Array.isArray(rows) || rows.length === 0) return null;
      const profile = mapProfile(rows[0]);
      if (!profile) {
        throw new AccountError('UNAVAILABLE', 'El perfil recibido no es válido.');
      }
      return profile;
    },
  };

  return port;
}
