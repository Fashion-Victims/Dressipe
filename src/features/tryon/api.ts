/**
 * Real adapter for TryonPort: POST /functions/v1/tryon (#21) and GET ?id= to poll (#22).
 * Consent, body photo, ownership and credits are verified server-side; the client
 * only sends {outfitId?, garmentIds} plus an Idempotency-Key.
 */
import { DomainError } from '../../contracts/account/index.ts';
import type { Session } from '../../contracts/account/index.ts';
import type { SessionSource } from '../../contracts/account/ports.ts';
import { parseTryon, parseTryonRequest } from '../../contracts/tryon/index.ts';
import type { TryonRef } from '../../contracts/tryon/index.ts';
import type { TryonPort } from '../../contracts/tryon/ports.ts';
import { createSupabaseHttp, isRecord } from '../account/http.ts';
import type { SupabaseConfig } from '../account/http.ts';

export type SupabaseTryonOptions = SupabaseConfig & {
  session: SessionSource;
  newKey?: () => string;
};

export function mapTryonRow(row: unknown, userId: string): TryonRef {
  if (!isRecord(row))
    throw new DomainError('INVALID_DATA', 'La respuesta de la prueba no es válida.');
  return parseTryon(
    {
      id: row.id,
      userId: row.user_id,
      garmentId: row.garment_id,
      outfitId: row.outfit_id ?? undefined,
      status: row.status,
      imagePath: row.image_path ?? undefined,
      errorCode: row.error_code ?? undefined,
      createdAt: row.created_at ?? undefined,
      previewUrl: row.preview_url ?? undefined,
      expiresAt: row.expires_at ?? undefined,
      garmentPoint:
        row.garment_x == null || row.garment_y == null
          ? undefined
          : { x: Number(row.garment_x), y: Number(row.garment_y) },
    },
    userId,
  );
}

function randomKey(): string {
  return (
    globalThis.crypto?.randomUUID?.() ??
    'k-' + Date.now() + '-' + Math.random().toString(36).slice(2)
  );
}

export function createSupabaseTryon(options: SupabaseTryonOptions): TryonPort {
  // Starting a try-on uploads images to the provider: allow more than the default 15 s.
  const http = createSupabaseHttp({ ...options, timeoutMs: options.timeoutMs ?? 60000 });
  const newKey = options.newKey ?? randomKey;
  /** Same action → same key across network retries; a new key only after a definitive answer. */
  const pendingKeys = new Map<string, string>();

  async function requireSession(): Promise<Session> {
    const session = await options.session();
    if (!session?.accessToken) {
      throw new DomainError('SESSION_REQUIRED', 'Inicia sesión para continuar.');
    }
    return session;
  }

  return {
    async createTryon(input) {
      const session = await requireSession();
      const request = parseTryonRequest(input);
      const fingerprint = JSON.stringify([
        request.outfitId ?? null,
        [...request.garmentIds].sort(),
      ]);
      const key = pendingKeys.get(fingerprint) ?? newKey();
      pendingKeys.set(fingerprint, key);
      try {
        const { body } = await http.request('/functions/v1/tryon', {
          method: 'POST',
          token: session.accessToken,
          headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key },
          body: JSON.stringify(request),
        });
        pendingKeys.delete(fingerprint);
        const rows = isRecord(body) && Array.isArray(body.tryons) ? body.tryons : body;
        if (!Array.isArray(rows)) {
          throw new DomainError('INVALID_DATA', 'La respuesta de la prueba no es válida.');
        }
        return rows.map((row) => mapTryonRow(row, session.userId));
      } catch (error) {
        // Keep the key only when the same action can safely be retried.
        if (!(error instanceof DomainError) || !error.retryable) pendingKeys.delete(fingerprint);
        throw error;
      }
    },

    async getTryon(id) {
      const session = await requireSession();
      if (!id.trim())
        throw new DomainError('INVALID_INPUT', 'Falta el identificador de la prueba.');
      // Polling goes through the Edge Function: it advances the provider job and copies
      // the result to our storage. RLS still limits the row to its owner.
      const { body } = await http.request('/functions/v1/tryon?id=' + encodeURIComponent(id), {
        method: 'GET',
        token: session.accessToken,
      });
      const row = isRecord(body) && 'tryon' in body ? body.tryon : body;
      if (!row) throw new DomainError('NOT_FOUND', 'No se ha encontrado esta prueba.');
      return mapTryonRow(row, session.userId);
    },
  };
}
