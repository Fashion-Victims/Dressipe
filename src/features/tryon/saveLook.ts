/**
 * «Guardar en el lookbook» (#20): hands a SaveLookRequest to D's public route /lookbook/save.
 * A never imports D's code; the route param is the agreed contract.
 */
import { TRYON_IMAGE_BUCKET } from '../../contracts/account/index.ts';
import { toSaveLookRequest } from '../../contracts/tryon/index.ts';
import type { SaveLookRequest, TryonRef } from '../../contracts/tryon/index.ts';
import { t } from '../../i18n/translate.ts';

export const SAVE_LOOK_PATHNAME = '/lookbook/save';

/** D reads `assets` (v1.1) and falls back to imagePaths; try-on images live in tryon-images. */
export type SaveLookParams = SaveLookRequest & { assets: { bucket: string; path: string }[] };

/** Only images already copied to our storage can be saved (provider previews expire). */
export function saveLookParams(
  tryons: TryonRef[],
  outfitId?: string,
  suggestedName = t('Mi prueba virtual'),
): SaveLookParams | undefined {
  const latest = new Map<string, TryonRef>();
  for (const tryon of tryons) latest.set(tryon.garmentId, tryon);
  const saved = [...latest.values()].filter((t) => t.status === 'ready' && t.imagePath);
  if (saved.length === 0) return undefined;
  const request = toSaveLookRequest(saved, outfitId);
  return {
    ...request,
    suggestedName,
    assets: request.imagePaths.map((path) => ({ bucket: TRYON_IMAGE_BUCKET, path })),
  };
}

export function saveLookRoute(tryons: TryonRef[], outfitId?: string) {
  const params = saveLookParams(tryons, outfitId);
  if (!params) return undefined;
  return { pathname: SAVE_LOOK_PATHNAME, params: { request: JSON.stringify(params) } } as const;
}
