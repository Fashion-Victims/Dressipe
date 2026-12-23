/**
 * Services for the try-on screen (#23), fixture or live like the other A runtimes.
 * Fixture: offline demo outfit with the demo profile (consent + body photo), zero credits.
 * Live: `tryon` Edge Function + the user's own outfit, garments and signed images.
 */
import { DomainError } from '../../contracts/account/index.ts';
import type { TryonGarment, TryonRef } from '../../contracts/tryon/index.ts';
import type { TryonPort } from '../../contracts/tryon/ports.ts';
import { completeProfile } from '../account/fixtures.ts';
import { getProfileRuntime } from '../account/onboardingRuntime.ts';
import { getAccountRuntime } from '../account/runtime.ts';
import { createSupabaseTryon } from './api.ts';
import { localGarmentImage, localTryonImage } from './demoAssets.ts';
import { createFakeGarments, createFakeOutfits } from './doubles.ts';
import { DEMO_OUTFIT_ID, DEMO_REJECTED_ID, fixtureGarments, fixtureOutfits } from './fixtures.ts';
import { createSupabaseLookups, type OutfitWithGarments } from './lookups.ts';
import { createMockTryon } from './mock.ts';
import { demoGarmentPoint } from './tryonPills.ts';

export type ImageSource = number | { uri: string };

export type TryonScreenRuntime = {
  mode: 'fixture' | 'live';
  tryon: TryonPort;
  userId(): Promise<string>;
  loadOutfit(outfitId: string): Promise<OutfitWithGarments>;
  garmentImage(garment: TryonGarment): Promise<ImageSource | undefined>;
  tryonImage(tryon: TryonRef): Promise<ImageSource | undefined>;
  /** «Antes» of the before/after toggle; undefined hides the toggle. */
  bodyPhoto(): Promise<ImageSource | undefined>;
};

function createFixtureRuntime(): TryonScreenRuntime {
  const profile = completeProfile;
  return {
    mode: 'fixture',
    tryon: createMockTryon({
      profile: async () => profile,
      garments: createFakeGarments(),
      outfits: createFakeOutfits(),
      rejectOnceGarmentIds: [DEMO_REJECTED_ID],
      pointFor: demoGarmentPoint,
    }),
    userId: async () => profile.userId,
    async loadOutfit(outfitId) {
      // Other domains' demo outfits live in their own stores: the offline demo always
      // shows A's demo outfit so the whole flow works without a backend.
      const outfit =
        fixtureOutfits.find((item) => item.id === outfitId) ??
        fixtureOutfits.find((item) => item.id === DEMO_OUTFIT_ID)!;
      const garments = outfit.garmentIds.flatMap((id) => {
        const garment = fixtureGarments.find((item) => item.id === id);
        return garment ? [structuredClone(garment)] : [];
      });
      return { outfit: structuredClone(outfit), garments };
    },
    garmentImage: async (garment) => localGarmentImage(garment.imagePath),
    tryonImage: async (tryon) => localTryonImage(tryon.asset),
    // The demo result shows another person than any bundled body photo: no fake «Antes».
    bodyPhoto: async () => undefined,
  };
}

function createLiveRuntime(): TryonScreenRuntime {
  const config = {
    url: process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
    publishableKey: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '',
    session: () => getAccountRuntime().account.getSession(),
  };
  const lookups = createSupabaseLookups(config);
  const signed = async (bucket: string, path: string) => ({
    uri: await lookups.signedUrl({ bucket, path }),
  });
  return {
    mode: 'live',
    tryon: createSupabaseTryon(config),
    async userId() {
      const session = await config.session();
      if (!session)
        throw new DomainError('SESSION_REQUIRED', 'Inicia sesión para usar el probador.');
      return session.userId;
    },
    loadOutfit: (outfitId) => lookups.loadOutfit(outfitId),
    garmentImage: (garment) => signed('garment-images', garment.imagePath),
    async tryonImage(tryon) {
      if (tryon.imagePath) return signed('tryon-images', tryon.imagePath);
      return tryon.previewUrl ? { uri: tryon.previewUrl } : undefined;
    },
    async bodyPhoto() {
      const profile = await getProfileRuntime().profile.getProfile();
      return profile.bodyPhotoPath ? signed('body-photos', profile.bodyPhotoPath) : undefined;
    },
  };
}

let runtime: TryonScreenRuntime | undefined;

export function getTryonScreenRuntime(): TryonScreenRuntime {
  if (!runtime) {
    // Expo only inlines EXPO_PUBLIC_* variables read by name.
    runtime =
      process.env.EXPO_PUBLIC_TRYON_MODE === 'live' ? createLiveRuntime() : createFixtureRuntime();
  }
  return runtime;
}

/** Tests, harnesses and the #83 integration can inject their own services. */
export function configureTryonScreen(next: TryonScreenRuntime | undefined) {
  runtime = next;
}
