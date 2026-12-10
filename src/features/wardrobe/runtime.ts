import { Image } from 'react-native';
import { DomainError } from '../../contracts/wardrobe/index.ts';
import type {
  AssetRef,
  GarmentFilter,
  GarmentRef,
  Session,
} from '../../contracts/wardrobe/index.ts';
import type { WardrobeReadPort } from '../../contracts/wardrobe/ports.ts';
import { createSupabaseWardrobe } from './api.ts';
import { localDemoImage } from './demoAssets.ts';
import { filterGarments } from './filter.ts';
import { fixtureGarments } from './fixtures.ts';

export type WardrobeMode = 'fixture' | 'live';
export type WardrobeRuntime = { mode: WardrobeMode; wardrobe: WardrobeReadPort };

const DEMO_LATENCY_MS = 300;

function delay(ms: number) {
  return new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });
}

const demo: WardrobeRuntime = {
  mode: 'fixture',
  wardrobe: {
    async listGarments(filter?: GarmentFilter): Promise<GarmentRef[]> {
      await delay(DEMO_LATENCY_MS);
      return filterGarments(fixtureGarments, filter);
    },
    async getGarment(id: string): Promise<GarmentRef> {
      await delay(DEMO_LATENCY_MS);
      const garment = fixtureGarments.find((item) => item.id === id);
      if (!garment) throw new DomainError('NOT_FOUND', 'No se ha encontrado esta prenda.');
      return garment;
    },
    async resolveAsset(asset: AssetRef): Promise<string> {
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
      wardrobe: createSupabaseWardrobe({
        url: process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
        publishableKey: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '',
        session,
      }),
    };
  }
  return live;
}
