import type {
  Failure,
  GarmentRef,
  OutfitRef,
  OutfitSuggestion,
  WearEvent,
} from '../../contracts/outfits/index.ts';
import type { WeatherRef } from '../../contracts/weather/index.ts';
import {
  fixtureCities,
  fixtureWeather,
  rainyWeather,
  warmWeather,
  weatherFailure,
} from '../../lib/weather/fixtures.ts';

/** Fixtures propios del bloque C. IDs compartidos de #1; datos e imágenes propios. */

export const DEMO_USER = 'demo-user-001';
export const DEMO_TOP_ID = 'demo-garment-top-001';
export const DEMO_BOTTOM_ID = 'demo-garment-bottom-001';
export const DEMO_OUTFIT_ID = 'demo-outfit-001';

export const DEMO_OUTFIT_IMAGE = 'assets/outfits/outfit-demo.png';

export { fixtureCities, fixtureWeather, rainyWeather, warmWeather, weatherFailure };

function garment(
  id: string,
  category: GarmentRef['category'],
  tags: string[],
  seasons: string[],
  colors: string[],
  options: { tryonable?: boolean; status?: GarmentRef['status']; archived?: boolean; user?: string; name?: string; wornCount?: number } = {},
): GarmentRef {
  const userId = options.user ?? DEMO_USER;
  return {
    id,
    userId,
    ...(options.name ? { name: options.name } : {}),
    ...(options.wornCount !== undefined ? { wornCount: options.wornCount } : {}),
    imagePath: userId + '/' + id + '.png',
    category,
    colors,
    seasons,
    styleTags: tags,
    tryonable: options.tryonable ?? true,
    status: options.status ?? 'ready',
    ...(options.archived ? { archived: true } : {}),
  };
}

export const fixtureGarments: GarmentRef[] = [
  garment(DEMO_TOP_ID, 'top', ['casual', 'básico'], ['primavera', 'verano', 'otoño', 'invierno'], ['blanco'], { name: 'Camiseta blanca', wornCount: 5 }),
  garment(DEMO_BOTTOM_ID, 'bottom', ['casual', 'diario'], ['otoño', 'invierno'], ['azul'], { name: 'Vaquero recto', wornCount: 5 }),
  garment('demo-garment-top-002', 'top', ['trabajo', 'formal'], ['primavera', 'otoño'], ['azul'], { name: 'Camisa azul', wornCount: 3 }),
  garment('demo-garment-bottom-002', 'bottom', ['formal', 'trabajo'], ['otoño', 'invierno'], ['negro'], { name: 'Pantalón negro', wornCount: 2 }),
  garment('demo-garment-dress-001', 'dress', ['fiesta', 'elegante'], ['primavera', 'verano'], ['rosa'], { name: 'Vestido midi', wornCount: 4 }),
  garment('demo-garment-outerwear-001', 'outerwear', ['abrigo', 'casual'], ['otoño', 'invierno'], ['beige'], { name: 'Abrigo beige', wornCount: 1 }),
  garment('demo-garment-shoes-001', 'shoes', ['casual', 'deporte'], ['primavera', 'verano', 'otoño', 'invierno'], ['blanco'], {
    tryonable: false,
    name: 'Zapatillas blancas',
    wornCount: 6,
  }),
  garment('demo-garment-shoes-002', 'shoes', ['abrigo', 'casual'], ['otoño', 'invierno'], ['marrón'], {
    tryonable: false,
    name: 'Botas marrones',
    wornCount: 2,
  }),
  garment('demo-garment-accessory-001', 'accessory', ['abrigo', 'complemento'], ['otoño', 'invierno'], ['verde'], {
    tryonable: false,
    name: 'Bufanda verde',
    wornCount: 3,
  }),
  garment('demo-garment-top-003', 'top', ['abrigo'], ['invierno'], ['gris'], { archived: true, name: 'Jersey gris', wornCount: 1 }),
  garment('demo-garment-top-004', 'top', ['casual'], ['verano'], ['verde'], { status: 'pending', name: 'Camiseta verde' }),
  garment('other-user-garment-001', 'top', ['casual'], ['verano'], ['rojo'], { user: 'other-user-002', name: 'Camiseta roja' }),
];

export const fixtureOutfits: OutfitRef[] = [
  {
    id: DEMO_OUTFIT_ID,
    userId: DEMO_USER,
    garmentIds: [DEMO_TOP_ID, DEMO_BOTTOM_ID],
    occasion: 'Casual',
    explanation: 'Camiseta blanca y vaquero recto para el día a día.',
    wornCount: 5,
  },
  {
    id: 'demo-outfit-002',
    userId: DEMO_USER,
    garmentIds: ['demo-garment-dress-001', 'demo-garment-shoes-001'],
    occasion: 'Fiesta',
    explanation: 'Vestido midi con zapatillas blancas.',
    wornCount: 0,
  },
];

/** Cinco usos históricos: editar el outfit después no puede moverlos a otra prenda. */
export const fixtureWearEvents: WearEvent[] = [1, 2, 3, 4, 5].map((day) => ({
  id: 'demo-wear-' + day,
  userId: DEMO_USER,
  outfitId: DEMO_OUTFIT_ID,
  garmentIds: [DEMO_TOP_ID, DEMO_BOTTOM_ID],
  occurredAt: '2026-12-0' + day + 'T09:00:00Z',
  idempotencyKey: 'demo-wear-key-' + day,
}));

export const fixtureSuggestions: OutfitSuggestion[] = [
  {
    occasion: 'Casual',
    explanation: 'Para Casual con Nublado · 14 °C: parte de arriba, parte de abajo, calzado.',
    garmentIds: [DEMO_TOP_ID, DEMO_BOTTOM_ID, 'demo-garment-shoes-001'],
  },
];

export const outfitFailure: Failure = {
  code: 'UNAVAILABLE',
  message: 'No se han podido cargar tus outfits. Inténtalo de nuevo.',
  retryable: true,
};

/** Estados que toda pantalla de C debe poder representar. */
export type AsyncState<T> =
  | { status: 'loading' }
  | { status: 'empty' }
  | { status: 'error'; error: Failure }
  | { status: 'success'; data: T };

export const outfitStates: Record<AsyncState<OutfitRef>['status'], AsyncState<OutfitRef>> = {
  loading: { status: 'loading' },
  empty: { status: 'empty' },
  error: { status: 'error', error: outfitFailure },
  success: { status: 'success', data: fixtureOutfits[0] },
};

export const suggestionStates: Record<
  AsyncState<OutfitSuggestion[]>['status'],
  AsyncState<OutfitSuggestion[]>
> = {
  loading: { status: 'loading' },
  empty: { status: 'empty' },
  error: { status: 'error', error: outfitFailure },
  success: { status: 'success', data: fixtureSuggestions },
};

export const weatherStates: Record<AsyncState<WeatherRef>['status'], AsyncState<WeatherRef>> = {
  loading: { status: 'loading' },
  empty: { status: 'empty' },
  error: { status: 'error', error: weatherFailure },
  success: { status: 'success', data: fixtureWeather },
};
