/**
 * Fixture implementation of TryonPort. Zero provider calls, zero credits.
 * Mirrors the server rules of #21 so the UI can be built and tested in isolation.
 */
import { DomainError, hasValidConsent, unwrap } from '../../contracts/account/index.ts';
import type { ProfileRef } from '../../contracts/account/index.ts';
import { canTryOn, parseTryonRequest } from '../../contracts/tryon/index.ts';
import type { GarmentPoint, TryonGarment, TryonRef } from '../../contracts/tryon/index.ts';
import type {
  GarmentLookupPort,
  OutfitLookupPort,
  TryonPort,
} from '../../contracts/tryon/ports.ts';

export type MockTryonOptions = {
  /** Current user's profile (consent + body photo), e.g. () => account.getProfile(). */
  profile: () => Promise<ProfileRef>;
  garments: GarmentLookupPort;
  outfits: OutfitLookupPort;
  /** Garments the fake provider rejects (GARMENT_REJECTED). */
  rejectGarmentIds?: string[];
  /** Garments rejected only on their first try, so «Reintentar» can be shown working. */
  rejectOnceGarmentIds?: string[];
  /** Simulate provider outage: every job ends in status 'error'. */
  providerDown?: boolean;
  /** Remaining credits (default 90, the project cap). */
  credits?: number;
  /** Polls needed to reach a terminal state (default 2: pending → processing → ready). */
  pollsToFinish?: number;
  /** Where the garment is in the demo result image (the real server asks a vision model). */
  pointFor?: (garment: TryonGarment) => GarmentPoint | null;
};

export function createMockTryon(options: MockTryonOptions): TryonPort & { creditsLeft(): number } {
  const jobs = new Map<string, { tryon: TryonRef; polls: number; garment?: TryonGarment }>();
  const reject = new Set(options.rejectGarmentIds ?? []);
  const rejectOnce = new Set(options.rejectOnceGarmentIds ?? []);
  const pollsToFinish = options.pollsToFinish ?? 2;
  let credits = options.credits ?? 90;
  let counter = 0;

  return {
    async createTryon(input) {
      const request = parseTryonRequest(input);
      const profile = await options.profile();
      const userId = profile.userId;
      if (!hasValidConsent(profile.consent)) {
        throw new DomainError(
          'CONSENT_REQUIRED',
          'Acepta el consentimiento para usar la prueba virtual.',
        );
      }
      if (!profile.bodyPhotoPath) {
        throw new DomainError(
          'BODY_PHOTO_REQUIRED',
          'Sube tu foto de cuerpo para probarte la ropa.',
        );
      }
      if (request.outfitId) {
        const outfit = unwrap(await options.outfits.getOutfit(request.outfitId));
        if (outfit.userId !== userId) throw new DomainError('FORBIDDEN', 'Este outfit no es tuyo.');
        if (request.garmentIds.some((id) => !outfit.garmentIds.includes(id))) {
          throw new DomainError('INVALID_INPUT', 'Alguna prenda no forma parte de este outfit.');
        }
      }
      const garments = new Map<string, TryonGarment>();
      for (const id of request.garmentIds) {
        const garment = unwrap(await options.garments.getGarment(id));
        garments.set(id, garment);
        if (garment.userId !== userId)
          throw new DomainError('FORBIDDEN', 'Esta prenda no es tuya.');
        if (!canTryOn(garment, userId)) {
          throw new DomainError(
            'GARMENT_NOT_TRYONABLE',
            'Esta prenda no se puede probar virtualmente.',
          );
        }
      }
      if (credits < request.garmentIds.length) {
        throw new DomainError('QUOTA_EXCEEDED', 'Has llegado al límite de pruebas virtuales.');
      }
      credits -= request.garmentIds.length;
      return request.garmentIds.map((garmentId) => {
        counter += 1;
        const tryon: TryonRef = {
          id: 'mock-tryon-' + counter.toString().padStart(3, '0'),
          userId,
          garmentId,
          status: 'pending',
        };
        if (request.outfitId) tryon.outfitId = request.outfitId;
        jobs.set(tryon.id, { tryon, polls: 0, garment: garments.get(garmentId) });
        return structuredClone(tryon);
      });
    },

    async getTryon(id) {
      const job = jobs.get(id);
      if (!job) throw new DomainError('NOT_FOUND', 'No se ha encontrado esta prueba.');
      const profile = await options.profile();
      if (job.tryon.userId !== profile.userId) {
        throw new DomainError('NOT_FOUND', 'No se ha encontrado esta prueba.');
      }
      if (job.tryon.status === 'pending' || job.tryon.status === 'processing') {
        job.polls += 1;
        if (job.polls >= pollsToFinish) {
          if (options.providerDown) {
            job.tryon = { ...job.tryon, status: 'error', errorCode: 'PROVIDER_ERROR' };
          } else if (reject.has(job.tryon.garmentId) || rejectOnce.delete(job.tryon.garmentId)) {
            job.tryon = { ...job.tryon, status: 'rejected', errorCode: 'GARMENT_REJECTED' };
          } else {
            const path = job.tryon.userId + '/tryon-' + job.tryon.id + '.png';
            job.tryon = {
              ...job.tryon,
              status: 'ready',
              imagePath: path,
              asset: { bucket: 'tryon-images', path },
            };
            const point = job.garment && options.pointFor?.(job.garment);
            if (point) job.tryon.garmentPoint = point;
          }
        } else {
          job.tryon = { ...job.tryon, status: 'processing' };
        }
      }
      return structuredClone(job.tryon);
    },

    creditsLeft: () => credits,
  };
}
