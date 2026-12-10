/** Agreement v1.1 (#1): every cross-domain call returns Result<T>. */

export type Failure = { code: string; message: string; retryable: boolean };
export type Result<T> = { ok: true; data: T } | { ok: false; error: Failure };

/** Typed error for profile, body photo and try-on. Auth keeps AccountError (US-01.x). */
export class DomainError extends Error {
  code: string;
  retryable: boolean;
  constructor(code: string, message: string, retryable = false) {
    super(message);
    this.name = 'DomainError';
    this.code = code;
    this.retryable = retryable;
  }
}

const FALLBACK_MESSAGE = 'Algo ha fallado. Inténtalo de nuevo.';

/** Accepts DomainError and AccountError (both carry code + retryable). */
export function toFailure(error: unknown): Failure {
  if (
    error instanceof Error &&
    typeof (error as { code?: unknown }).code === 'string' &&
    typeof (error as { retryable?: unknown }).retryable === 'boolean'
  ) {
    const typed = error as Error & { code: string; retryable: boolean };
    return { code: typed.code, message: typed.message, retryable: typed.retryable };
  }
  return { code: 'UNAVAILABLE', message: FALLBACK_MESSAGE, retryable: true };
}

export async function result<T>(operation: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await operation() };
  } catch (error) {
    return { ok: false, error: toFailure(error) };
  }
}

export function unwrap<T>(value: Result<T>): T {
  if (value.ok) return value.data;
  throw new DomainError(value.error.code, value.error.message, value.error.retryable);
}
