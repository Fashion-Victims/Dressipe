import type { GarmentUsage, OutfitRef, WearEventRef } from '../../contracts/wardrobe/index.ts';
import { DEMO_USER } from './demoUser.ts';

export const fixtureOutfits: OutfitRef[] = [
  {
    id: 'demo-outfit-001',
    userId: DEMO_USER,
    garmentIds: ['demo-garment-top-002', 'demo-garment-bottom-001'],
    occasion: 'Casual',
    explanation: 'Camisa azul y vaquero recto para el día a día.',
  },
  {
    id: 'demo-outfit-002',
    userId: DEMO_USER,
    garmentIds: ['demo-garment-dress-001', 'demo-garment-shoes-001'],
    occasion: 'Fin de semana',
    explanation: 'Vestido midi con zapatillas.',
  },
];

const wornTop = ['demo-garment-top-001', 'demo-garment-bottom-001'];

export const fixtureWearEvents: WearEventRef[] = [1, 2, 3, 4, 5].map((day) => ({
  id: 'demo-wear-' + day,
  userId: DEMO_USER,
  outfitId: 'demo-outfit-001',
  garmentIds: wornTop,
  occurredAt: '2026-12-0' + day + 'T09:00:00Z',
}));

export function usageForGarment(
  events: WearEventRef[],
  outfits: OutfitRef[],
  garmentId: string,
): GarmentUsage {
  const relevant = events.filter((event) => event.garmentIds.includes(garmentId));
  const dates = relevant.map((event) => event.occurredAt).sort();
  const outfitIds = [...new Set(relevant.map((event) => event.outfitId))];
  const resolved = outfitIds
    .map((id) => outfits.find((outfit) => outfit.id === id))
    .filter((outfit): outfit is OutfitRef => Boolean(outfit));
  return {
    wornCount: relevant.length,
    lastWornAt: dates.length > 0 ? dates[dates.length - 1] : undefined,
    outfits: resolved,
  };
}
