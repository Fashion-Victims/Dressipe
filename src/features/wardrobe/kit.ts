import {
  ALLOWED_IMAGE_MIME_TYPES,
  DomainError,
  assertImageWithinLimit,
  parseCreateGarment,
  parseUpdateGarment,
  parseUpdateGarmentTags,
} from '../../contracts/wardrobe/index.ts';
import type {
  AssetRef,
  CreateGarmentInput,
  GarmentFilter,
  GarmentRef,
  OutfitRef,
  UpdateGarmentInput,
  UpdateGarmentTagsInput,
  WearEventRef,
} from '../../contracts/wardrobe/index.ts';
import type { UploadGarmentImageInput, WardrobePort } from '../../contracts/wardrobe/ports.ts';
import { DEMO_USER } from './demoUser.ts';
import { filterGarments } from './filter.ts';
import { fixtureTagsFor, garmentFixtures } from './fixturesData.ts';
import { fixtureOutfits, fixtureWearEvents, usageForGarment } from './usage.ts';

export type KitScenario = 'success' | 'empty' | 'error' | 'loading';
export const KIT_SCENARIOS: KitScenario[] = ['success', 'empty', 'error', 'loading'];

export type FixtureWardrobeOptions = {
  scenario?: KitScenario;
  delayMs?: number;
  userId?: string;
  garments?: GarmentRef[];
  outfits?: OutfitRef[];
  events?: WearEventRef[];
};

function cloneGarment(garment: GarmentRef): GarmentRef {
  return {
    ...garment,
    colors: [...garment.colors],
    seasons: [...garment.seasons],
    styleTags: [...garment.styleTags],
    ...(garment.asset ? { asset: { ...garment.asset } } : {}),
  };
}

function cloneOutfit(outfit: OutfitRef): OutfitRef {
  return { ...outfit, garmentIds: [...outfit.garmentIds] };
}

function cloneEvent(event: WearEventRef): WearEventRef {
  return { ...event, garmentIds: [...event.garmentIds] };
}

/**
 * Pure in-memory wardrobe implementing the v1.1 contract. It has no Expo/React/network imports,
 * so other domains and Node tests can consume it as a local double of B.
 */
export function createFixtureWardrobe(options: FixtureWardrobeOptions = {}): WardrobePort {
  const scenario = options.scenario ?? 'success';
  const userId = options.userId ?? DEMO_USER;
  const garments: GarmentRef[] = (
    options.garments ?? (scenario === 'empty' ? [] : garmentFixtures)
  ).map(cloneGarment);
  const outfits = (options.outfits ?? fixtureOutfits).map(cloneOutfit);
  const events = (options.events ?? fixtureWearEvents).map(cloneEvent);
  const uploaded = new Map<string, string>();

  function wait(): Promise<void> {
    if (scenario !== 'loading') return Promise.resolve();
    return new Promise((resolve) => {
      setTimeout(resolve, options.delayMs ?? 25);
    });
  }

  function guard() {
    if (scenario === 'error') {
      throw new DomainError('KIT_ERROR', 'El kit está configurado para fallar.', true);
    }
  }

  function find(id: string): GarmentRef {
    const garment = garments.find((item) => item.id === id);
    if (!garment) throw new DomainError('NOT_FOUND', 'No se ha encontrado esta prenda.');
    return garment;
  }

  function upsert(garment: GarmentRef) {
    const index = garments.findIndex((item) => item.id === garment.id);
    if (index >= 0) garments[index] = garment;
    else garments.unshift(garment);
  }

  return {
    async listGarments(filter?: GarmentFilter) {
      guard();
      await wait();
      return filterGarments(garments, filter ?? {});
    },
    async getGarment(id: string) {
      guard();
      await wait();
      return find(id);
    },
    async resolveAsset(asset: AssetRef) {
      guard();
      await wait();
      if (asset.bucket !== 'garment-images' || !asset.path.startsWith(userId + '/')) {
        throw new DomainError('FORBIDDEN_ASSET', 'La imagen no pertenece a tu armario.');
      }
      return 'kit://garment-images/' + asset.path;
    },
    async uploadGarmentImage(input: UploadGarmentImageInput) {
      guard();
      await wait();
      if (!input.id.trim()) throw new DomainError('INVALID_INPUT', 'Falta la prenda a subir.');
      assertImageWithinLimit(input.size);
      if (
        !ALLOWED_IMAGE_MIME_TYPES.includes(
          input.mimeType.toLowerCase() as (typeof ALLOWED_IMAGE_MIME_TYPES)[number],
        )
      ) {
        throw new DomainError('INVALID_IMAGE', 'El formato de la imagen no es válido.');
      }
      const path = userId + '/' + input.id + '.jpg';
      uploaded.set(path, input.uri);
      return { bucket: 'garment-images', path };
    },
    async createGarment(input: CreateGarmentInput) {
      guard();
      await wait();
      const parsed = parseCreateGarment(input, userId);
      const garment: GarmentRef = {
        id: parsed.id,
        userId: parsed.userId,
        imagePath: parsed.asset.path,
        asset: parsed.asset,
        category: parsed.category,
        colors: parsed.colors ?? [],
        seasons: parsed.seasons ?? [],
        styleTags: parsed.styleTags ?? [],
        tryonable: parsed.tryonable ?? false,
        status: 'pending',
        createdAt: '2026-12-10T12:00:00Z',
      };
      if (parsed.name) garment.name = parsed.name;
      upsert(garment);
      return garment;
    },
    async updateGarment(input: UpdateGarmentInput) {
      guard();
      await wait();
      const parsed = parseUpdateGarment(input, userId);
      const existing = find(parsed.id);
      const garment: GarmentRef = {
        ...existing,
        category: parsed.category ?? existing.category,
        colors: parsed.colors ?? existing.colors,
        seasons: parsed.seasons ?? existing.seasons,
        styleTags: parsed.styleTags ?? existing.styleTags,
        tryonable: parsed.tryonable ?? existing.tryonable,
        status: parsed.status ?? existing.status,
      };
      if (parsed.name !== undefined) garment.name = parsed.name;
      if (parsed.archived !== undefined) {
        if (parsed.archived) garment.archived = true;
        else delete garment.archived;
      }
      upsert(garment);
      return garment;
    },
    async tagGarment(id: string) {
      guard();
      await wait();
      return fixtureTagsFor(find(id));
    },
    async updateGarmentTags(input: UpdateGarmentTagsInput) {
      guard();
      await wait();
      const parsed = parseUpdateGarmentTags(input, userId);
      const existing = find(parsed.id);
      const garment: GarmentRef = {
        ...existing,
        category: parsed.tags.category,
        colors: [...parsed.tags.colors],
        seasons: [...parsed.tags.seasons],
        styleTags: [...parsed.tags.styleTags],
        tryonable: parsed.tags.tryonable,
        status: 'ready',
      };
      upsert(garment);
      return garment;
    },
    async getGarmentUsage(id: string) {
      guard();
      await wait();
      find(id);
      return usageForGarment(events, outfits, id);
    },
    async listOutfitsByGarment(id: string) {
      guard();
      await wait();
      find(id);
      return usageForGarment(events, outfits, id).outfits;
    },
    async archiveGarment(id: string) {
      guard();
      await wait();
      const garment: GarmentRef = { ...find(id), archived: true };
      upsert(garment);
      return garment;
    },
    async deleteGarment(id: string) {
      guard();
      await wait();
      find(id);
      const index = garments.findIndex((item) => item.id === id);
      garments.splice(index, 1);
    },
  };
}

export function emptyFixtureWardrobe(): WardrobePort {
  return createFixtureWardrobe({ scenario: 'empty' });
}

export function failingFixtureWardrobe(): WardrobePort {
  return createFixtureWardrobe({ scenario: 'error' });
}

export function loadingFixtureWardrobe(delayMs = 25): WardrobePort {
  return createFixtureWardrobe({ scenario: 'loading', delayMs });
}
