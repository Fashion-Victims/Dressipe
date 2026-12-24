/**
 * Composición de las pantallas de C («¿Qué me pongo?», propuestas y detalle del outfit):
 * A (sesión + perfil), B (armario) y C (outfits + tiempo). Igual que `todayRuntime.ts`,
 * vive en la capa de integración para que `src/features/outfits` no importe otros dominios.
 *
 * En modo fixture devuelve `undefined` y cada hook usa sus datos de ejemplo; en live las
 * pantallas leen las prendas, el perfil y los outfits reales de la usuaria.
 */
import type { Session } from '../contracts/account/index.ts';
import {
  parseSaveLookRequest,
  parseTryonRequest,
  result,
  type GarmentRef,
} from '../contracts/outfits/index.ts';
import type { SaveLookRequestPort, TryonRequestPort } from '../contracts/outfits/ports.ts';
import type { CityRef } from '../contracts/weather/index.ts';
import { getProfileRuntime } from '../features/account/onboardingRuntime.ts';
import { getAccountRuntime } from '../features/account/runtime.ts';
import { createOutfitsRuntime, type OutfitsRuntime } from '../features/outfits/runtime.ts';
import type { OutfitDetailDeps } from '../features/outfits/useOutfitDetail.ts';
import type { SuggestionsDeps } from '../features/outfits/useSuggestionsScreen.ts';
import type { WhatToWearDeps } from '../features/outfits/useWhatToWear.ts';
import { getWardrobeRuntime } from '../features/wardrobe/runtime.ts';
import { createWeatherService } from '../lib/weather/index.ts';
import { resolveGarmentImage } from './garmentImage.ts';

type OwnProfile = { userId: string; city: CityRef | null };

function activeSession(): Promise<Session | null> {
  return getAccountRuntime().account.getSession();
}

function outfitsRuntime(): OutfitsRuntime {
  return createOutfitsRuntime(
    {
      // Expo solo inlinea las variables EXPO_PUBLIC_* leídas por nombre.
      EXPO_PUBLIC_OUTFITS_MODE: process.env.EXPO_PUBLIC_OUTFITS_MODE,
      EXPO_PUBLIC_SUPABASE_URL: process.env.EXPO_PUBLIC_SUPABASE_URL,
      EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    },
    { session: () => activeSession() },
  );
}

/** Shared live pieces: session, profile, the user's own garments and the weather service. */
function liveBase(outfits: OutfitsRuntime) {
  const weather = createWeatherService({
    geocoding: outfits.geocoding,
    weather: outfits.weather,
  });
  return {
    mode: 'live' as const,
    getWeather: (city: CityRef) => weather.getWeather(city),
    getLastWeather: (city: CityRef) => weather.getLastWeather(city),
    async loadProfile(): Promise<OwnProfile | null> {
      const session = await activeSession();
      if (!session) return null;
      const profile = await getProfileRuntime().profile.getProfile();
      return { userId: session.userId, city: profile.city };
    },
    async listGarments(): Promise<GarmentRef[]> {
      if (!(await activeSession())) return [];
      // El mismo puerto que la pestaña Armario: en live RLS limita a la sesión actual.
      return getWardrobeRuntime().wardrobe.listGarments();
    },
  };
}

/**
 * C hands TryonRequest to A and SaveLookRequest to D through the route: A's /tryon/[id] and
 * D's /lookbook/save load the outfit themselves. These receivers only check the contract.
 */
export function createRouteHandoffPorts(): {
  tryonPort: TryonRequestPort;
  saveLookPort: SaveLookRequestPort;
} {
  return {
    tryonPort: {
      requestTryon: (request) =>
        result(async () => {
          parseTryonRequest(request);
          return { requested: true as const };
        }),
    },
    saveLookPort: {
      saveLook: (request) =>
        result(async () => {
          parseSaveLookRequest(request);
          return { accepted: true as const };
        }),
    },
  };
}

export function createWhatToWearDeps(): WhatToWearDeps | undefined {
  const outfits = outfitsRuntime();
  if (outfits.mode !== 'live') return undefined;
  return liveBase(outfits);
}

export function createSuggestionsDeps(): SuggestionsDeps | undefined {
  const outfits = outfitsRuntime();
  if (outfits.mode !== 'live') return undefined;
  return {
    ...liveBase(outfits),
    suggestOutfits: (request) => outfits.outfits.suggestOutfits(request),
    saveOutfit: (draft) => outfits.outfits.saveOutfit(draft),
    resolveGarmentImage,
  };
}

export function createOutfitDetailDeps(): OutfitDetailDeps | undefined {
  const outfits = outfitsRuntime();
  if (outfits.mode !== 'live') return undefined;
  const base = liveBase(outfits);
  return {
    mode: 'live',
    listGarments: base.listGarments,
    getOutfit: (id) => outfits.outfits.getOutfit(id),
    replaceGarment: (request) => outfits.outfits.replaceGarment(request),
    markOutfitWorn: (request) => outfits.outfits.markOutfitWorn(request),
    resolveGarmentImage,
    ...createRouteHandoffPorts(),
  };
}
