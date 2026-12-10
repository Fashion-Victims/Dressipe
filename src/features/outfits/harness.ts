import type {
  GarmentCatalogPort,
  OutfitsPort,
  ProfileLookupPort,
  SaveLookRequestPort,
  TryonRequestPort,
} from '../../contracts/outfits/ports.ts';
import type { GeocodingPort, WeatherPort } from '../../contracts/weather/ports.ts';
import { createFixtureWeather } from '../../lib/weather/mock.ts';
import {
  createFakeGarments,
  createFakeProfile,
  createFakeSaveLookRequests,
  createFakeTryonRequests,
} from './doubles.ts';
import { fixtureCities, fixtureGarments } from './fixtures.ts';
import { createFixtureOutfits } from './mock.ts';
import type { KitScenario } from './mock.ts';

export type IsolatedHarnessOptions = {
  scenario?: KitScenario;
  garments?: GarmentCatalogPort;
  profile?: ProfileLookupPort;
  weather?: WeatherPort & GeocodingPort;
  delayMs?: number;
};

export type IsolatedHarness = {
  outfits: OutfitsPort;
  garments: GarmentCatalogPort;
  profile: ProfileLookupPort;
  tryon: TryonRequestPort & { received: unknown[] };
  saveLook: SaveLookRequestPort & { received: unknown[] };
  weather: WeatherPort & GeocodingPort;
};

/**
 * Arnés mínimo y autónomo: dobles de A/B/D, mock de tiempo y mock de C. No
 * necesita credenciales, funciones de otras participantes ni datos reales.
 * Los cruces con adaptadores reales se verifican en F1 (#83).
 */
export function createIsolatedOutfitsHarness(
  options: IsolatedHarnessOptions = {},
): IsolatedHarness {
  const weather = options.weather ?? createFixtureWeather();
  const garments = options.garments ?? createFakeGarments();
  const fixtures =
    options.scenario === 'empty' && options.garments === undefined ? [] : fixtureGarments;
  const outfits = createFixtureOutfits({
    scenario: options.scenario,
    garments: fixtures,
    weather,
    city: fixtureCities[0],
    delayMs: options.delayMs,
  });
  return {
    outfits,
    garments,
    profile: options.profile ?? createFakeProfile(),
    tryon: createFakeTryonRequests(),
    saveLook: createFakeSaveLookRequests(),
    weather,
  };
}
