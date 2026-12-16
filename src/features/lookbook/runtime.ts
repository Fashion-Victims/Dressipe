import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { Asset } from 'expo-asset';
import type { DomainDPort, OutfitPort, WardrobePort } from '../../contracts/lookbook/index.ts';
import { DomainError } from '../../contracts/lookbook/index.ts';
import { fixtureAssets, fixtureInspiration, fixtureWardrobe, DEMO_USER } from '../inspiration/fixtures';
import { matchByAttributes } from '../inspiration/matching';
import { createLocalLookRepository } from './repository';

export type DomainRuntime = { domain: DomainDPort; wardrobe: WardrobePort; outfits: OutfitPort };
const local = createLocalLookRepository(AsyncStorage, DEMO_USER, Crypto.randomUUID);
const demo: DomainRuntime = {
  domain: {
    mode: 'fixture', userId: DEMO_USER, ...local,
    async analyzeInspiration(input) {
      if (!input.fixture) throw new DomainError('DEMO_ONLY', 'La demo usa una inspiración de ejemplo. El análisis de tus imágenes no está disponible en esta demo.');
      return fixtureInspiration;
    },
    async getInspiration(id) { if (id !== fixtureInspiration.id) throw new DomainError('NOT_FOUND', 'No se ha encontrado esta inspiración.'); return fixtureInspiration; },
    async matchInspiration(inspiration, garments) { return matchByAttributes(inspiration, garments, DEMO_USER); },
    async resolveAsset(asset) {
      if (!asset.path.startsWith(DEMO_USER + '/')) throw new DomainError('FORBIDDEN', 'Imagen no disponible.');
      const key = asset.path.split('/').pop()?.replace('.png', '') as keyof typeof fixtureAssets;
      if (!Object.hasOwn(fixtureAssets, key)) throw new DomainError('NOT_FOUND', 'Imagen no disponible.');
      const source = Asset.fromModule(fixtureAssets[key]);
      await source.downloadAsync();
      return source.localUri ?? source.uri;
    },
  },
  wardrobe: { async listGarments() { return JSON.parse(JSON.stringify(fixtureWardrobe)); } },
  outfits: {
    async saveOutfit(draft) {
      const outfit = { ...draft, id: Crypto.randomUUID() };
      await AsyncStorage.setItem('dressipe:domain-d:demo-outfit:' + outfit.id, JSON.stringify(outfit));
      return outfit;
    },
  },
};
let configured: DomainRuntime | undefined;
/** A injects a verified session adapter; B/C inject their public ports. Call again on session refresh/logout. */
export function configureDomainD(runtime: DomainRuntime | undefined) { configured = runtime; }
export function getDomainRuntime(): DomainRuntime {
  if (configured) return configured;
  if (process.env.EXPO_PUBLIC_DOMAIN_D_MODE === 'live' || process.env.EXPO_PUBLIC_ACCOUNT_MODE === 'live') throw new DomainError('SESSION_REQUIRED', 'Inicia sesión para abrir tu lookbook.');
  return demo;
}
export const newRequestId = () => Crypto.randomUUID();
