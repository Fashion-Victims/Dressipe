import { Image } from 'react-native';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  DomainError,
  assertImageWithinLimit,
} from '../../contracts/wardrobe/index.ts';
import type {
  AssetRef,
  Category,
  CreateGarmentInput,
  GarmentFilter,
  GarmentRef,
  GarmentTags,
  GarmentUsage,
  OutfitRef,
  Session,
  UpdateGarmentTagsInput,
} from '../../contracts/wardrobe/index.ts';
import type { UploadGarmentImageInput, WardrobePort } from '../../contracts/wardrobe/ports.ts';
import { createSupabaseWardrobe } from './api.ts';
import { localDemoImage } from './demoAssets.ts';
import { filterGarments } from './filter.ts';
import { DEMO_USER, fixtureGarments } from './fixtures.ts';
import { fixtureOutfits, fixtureWearEvents, usageForGarment } from './usage.ts';

export type WardrobeMode = 'fixture' | 'live';
export type WardrobeRuntime = { mode: WardrobeMode; userId: string; wardrobe: WardrobePort };

const DEMO_LATENCY_MS = 300;
const DEMO_UPLOAD_MS = 600;

function delay(ms: number) {
  return new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });
}

const demoCreated: GarmentRef[] = [];
const demoUploaded = new Map<string, string>();
const demoDeleted = new Set<string>();

function demoGarments(): GarmentRef[] {
  const created = new Set(demoCreated.map((garment) => garment.id));
  return [...demoCreated, ...fixtureGarments.filter((garment) => !created.has(garment.id))].filter(
    (garment) => !demoDeleted.has(garment.id),
  );
}

function upsertDemo(garment: GarmentRef) {
  const index = demoCreated.findIndex((item) => item.id === garment.id);
  if (index >= 0) demoCreated[index] = garment;
  else demoCreated.unshift(garment);
}

const TAG_DEFAULTS: Record<
  Category,
  { colors: string[]; seasons: string[]; styleTags: string[]; tryonable: boolean }
> = {
  top: {
    colors: ['blanco'],
    seasons: ['primavera', 'verano'],
    styleTags: ['casual', 'básico'],
    tryonable: true,
  },
  bottom: {
    colors: ['azul'],
    seasons: ['otoño', 'invierno'],
    styleTags: ['casual', 'diario'],
    tryonable: true,
  },
  dress: {
    colors: ['rosa'],
    seasons: ['primavera', 'verano'],
    styleTags: ['fiesta', 'elegante'],
    tryonable: true,
  },
  outerwear: {
    colors: ['beige'],
    seasons: ['otoño', 'invierno'],
    styleTags: ['abrigo', 'casual'],
    tryonable: true,
  },
  shoes: {
    colors: ['blanco'],
    seasons: ['primavera', 'verano', 'otoño', 'invierno'],
    styleTags: ['casual', 'deporte'],
    tryonable: false,
  },
  bag: {
    colors: ['marrón'],
    seasons: ['primavera', 'verano', 'otoño', 'invierno'],
    styleTags: ['diario', 'complemento'],
    tryonable: false,
  },
  accessory: {
    colors: ['negro'],
    seasons: ['primavera', 'verano', 'otoño', 'invierno'],
    styleTags: ['complemento'],
    tryonable: false,
  },
};

function fixtureTagsFor(garment: GarmentRef): GarmentTags {
  const defaults = TAG_DEFAULTS[garment.category];
  return {
    category: garment.category,
    colors: garment.colors.length > 0 ? garment.colors : defaults.colors,
    seasons: garment.seasons.length > 0 ? garment.seasons : defaults.seasons,
    styleTags: garment.styleTags.length > 0 ? garment.styleTags : defaults.styleTags,
    tryonable: defaults.tryonable,
  };
}

const demo: WardrobeRuntime = {
  mode: 'fixture',
  userId: DEMO_USER,
  wardrobe: {
    async listGarments(filter?: GarmentFilter): Promise<GarmentRef[]> {
      await delay(DEMO_LATENCY_MS);
      return filterGarments(demoGarments(), filter);
    },
    async getGarment(id: string): Promise<GarmentRef> {
      await delay(DEMO_LATENCY_MS);
      const garment = demoGarments().find((item) => item.id === id);
      if (!garment) throw new DomainError('NOT_FOUND', 'No se ha encontrado esta prenda.');
      return garment;
    },
    async resolveAsset(asset: AssetRef): Promise<string> {
      if (demoUploaded.has(asset.path)) return demoUploaded.get(asset.path)!;
      const module = localDemoImage(asset);
      if (module === undefined) {
        throw new DomainError('NOT_FOUND', 'No se ha encontrado esta imagen.');
      }
      const resolved = Image.resolveAssetSource(module);
      if (!resolved || !resolved.uri) {
        throw new DomainError('NOT_FOUND', 'No se ha encontrado esta imagen.');
      }
      return resolved.uri;
    },
    async uploadGarmentImage(input: UploadGarmentImageInput): Promise<AssetRef> {
      await delay(DEMO_UPLOAD_MS);
      if (!input.id.trim()) throw new DomainError('INVALID_INPUT', 'Falta la prenda a subir.');
      assertImageWithinLimit(input.size);
      if (
        !ALLOWED_IMAGE_MIME_TYPES.includes(
          input.mimeType.toLowerCase() as (typeof ALLOWED_IMAGE_MIME_TYPES)[number],
        )
      ) {
        throw new DomainError('INVALID_IMAGE', 'El formato de la imagen no es válido.');
      }
      const path = DEMO_USER + '/' + input.id + '.jpg';
      demoUploaded.set(path, input.uri);
      return { bucket: 'garment-images', path };
    },
    async createGarment(input: CreateGarmentInput): Promise<GarmentRef> {
      await delay(DEMO_LATENCY_MS);
      const garment: GarmentRef = {
        id: input.id,
        userId: input.userId,
        imagePath: input.asset.path,
        asset: input.asset,
        category: input.category,
        colors: input.colors ?? [],
        seasons: input.seasons ?? [],
        styleTags: input.styleTags ?? [],
        tryonable: input.tryonable ?? false,
        status: 'pending',
        createdAt: new Date().toISOString(),
      };
      if (input.name) garment.name = input.name;
      upsertDemo(garment);
      return garment;
    },
    async tagGarment(id: string): Promise<GarmentTags> {
      await delay(DEMO_LATENCY_MS);
      const garment = demoGarments().find((item) => item.id === id);
      if (!garment) throw new DomainError('NOT_FOUND', 'No se ha encontrado esta prenda.');
      return fixtureTagsFor(garment);
    },
    async updateGarmentTags(input: UpdateGarmentTagsInput): Promise<GarmentRef> {
      await delay(DEMO_LATENCY_MS);
      const existing = demoGarments().find((item) => item.id === input.id);
      if (!existing) throw new DomainError('NOT_FOUND', 'No se ha encontrado esta prenda.');
      const garment: GarmentRef = {
        ...existing,
        category: input.tags.category,
        colors: input.tags.colors,
        seasons: input.tags.seasons,
        styleTags: input.tags.styleTags,
        tryonable: input.tags.tryonable,
        status: 'ready',
      };
      upsertDemo(garment);
      return garment;
    },
    async getGarmentUsage(id: string): Promise<GarmentUsage> {
      await delay(DEMO_LATENCY_MS);
      const garment = demoGarments().find((item) => item.id === id);
      if (!garment) throw new DomainError('NOT_FOUND', 'No se ha encontrado esta prenda.');
      return usageForGarment(fixtureWearEvents, fixtureOutfits, id);
    },
    async listOutfitsByGarment(id: string): Promise<OutfitRef[]> {
      await delay(DEMO_LATENCY_MS);
      const garment = demoGarments().find((item) => item.id === id);
      if (!garment) throw new DomainError('NOT_FOUND', 'No se ha encontrado esta prenda.');
      return usageForGarment(fixtureWearEvents, fixtureOutfits, id).outfits;
    },
    async archiveGarment(id: string): Promise<GarmentRef> {
      await delay(DEMO_LATENCY_MS);
      const existing = demoGarments().find((item) => item.id === id);
      if (!existing) throw new DomainError('NOT_FOUND', 'No se ha encontrado esta prenda.');
      const garment: GarmentRef = { ...existing, archived: true };
      upsertDemo(garment);
      return garment;
    },
    async deleteGarment(id: string): Promise<void> {
      await delay(DEMO_LATENCY_MS);
      const existing = demoGarments().find((item) => item.id === id);
      if (!existing) throw new DomainError('NOT_FOUND', 'No se ha encontrado esta prenda.');
      const index = demoCreated.findIndex((item) => item.id === id);
      if (index >= 0) demoCreated.splice(index, 1);
      demoDeleted.add(id);
      if (existing.asset) demoUploaded.delete(existing.asset.path);
    },
  },
};

let session: Session | undefined;
let live: WardrobeRuntime | undefined;

/** A injects the verified session; call again on refresh or logout. */
export function configureWardrobeSession(next?: Session) {
  session = next;
  live = undefined;
}

export function getWardrobeRuntime(): WardrobeRuntime {
  if (process.env.EXPO_PUBLIC_WARDROBE_MODE !== 'live') return demo;
  if (!session) {
    throw new DomainError('SESSION_REQUIRED', 'Inicia sesión para abrir tu armario.');
  }
  if (!live) {
    live = {
      mode: 'live',
      userId: session.userId,
      wardrobe: createSupabaseWardrobe({
        url: process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
        publishableKey: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '',
        session,
      }),
    };
  }
  return live;
}
