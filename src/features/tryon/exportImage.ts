/**
 * Pure helpers for the try-on result actions (download / share). They take the resolver as an
 * argument so they stay free of React Native and can run in node tests.
 */
import type { ImageSource } from './screenRuntime.ts';

export type ExportIntent = 'download' | 'share';
export type ExportResult = 'shared' | 'downloaded' | 'cancelled';

/** Bundled demo images are module numbers; live results are signed `{ uri }` sources. */
export function imageSourceUri(
  source: ImageSource | undefined,
  resolveAsset: (module: number) => { uri?: string } | null | undefined,
): string | undefined {
  if (source === undefined) return undefined;
  if (typeof source === 'number') return resolveAsset(source)?.uri || undefined;
  return source.uri || undefined;
}

/** Feedback after the action; nothing when the user cancels or the share sheet already confirms. */
export function exportResultMessage(result: ExportResult): string | undefined {
  return result === 'downloaded' ? 'Imagen descargada.' : undefined;
}

export function exportErrorMessage(error: unknown, intent: ExportIntent): string {
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message: unknown }).message;
    if (typeof message === 'string' && message.trim()) return message;
  }
  return intent === 'share'
    ? 'No se ha podido compartir la imagen. Inténtalo de nuevo.'
    : 'No se ha podido descargar la imagen. Inténtalo de nuevo.';
}

export type ToastTone = 'success' | 'error';

/** Success toasts close by themselves; errors stay until closed because they say what to do. */
export function toastDuration(tone: ToastTone): number | undefined {
  return tone === 'success' ? 3000 : undefined;
}
