/**
 * Composición de la portada «Hoy»: A (sesión + perfil), B (armario) y C (outfits + tiempo).
 * Vive en la capa de integración, nunca dentro de `src/features/outfits`, para que la
 * frontera del bloque C («C never imports another domain») siga intacta.
 */
import type { Session } from '../contracts/account/index.ts';
import type { GarmentRef, OutfitRef } from '../contracts/outfits/index.ts';
import type { SessionSource } from '../contracts/outfits/ports.ts';
import { getProfileRuntime } from '../features/account/onboardingRuntime.ts';
import { getAccountRuntime } from '../features/account/runtime.ts';
import { displayNameFor } from '../features/account/profileView.ts';
import { getWardrobeRuntime } from '../features/wardrobe/runtime.ts';
import { getDomainRuntime } from '../features/lookbook/runtime.ts';
import { createOutfitsRuntime } from '../features/outfits/runtime.ts';
import type { TodayDeps, TodayLook, TodayProfile } from '../features/outfits/useTodayScreen.ts';
import { latestLookFromLookbook } from './todayLook.ts';
import { createWeatherService } from '../lib/weather/index.ts';

function activeSession(): Promise<Session | null> {
  return getAccountRuntime().account.getSession();
}

/**
 * Dependencias reales de la portada: el saludo, la ciudad y las prendas salen de la
 * sesión y el perfil de la usuaria; los outfits y el tiempo del runtime de C
 * (fixture con datos de ejemplo, live con Supabase + Open-Meteo).
 */
export function createTodayDeps(): TodayDeps {
  const session: SessionSource = () => activeSession();
  const outfits = createOutfitsRuntime(
    {
      // Expo solo inlinea las variables EXPO_PUBLIC_* leídas por nombre.
      EXPO_PUBLIC_OUTFITS_MODE: process.env.EXPO_PUBLIC_OUTFITS_MODE,
      EXPO_PUBLIC_SUPABASE_URL: process.env.EXPO_PUBLIC_SUPABASE_URL,
      EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    },
    { session },
  );
  const weather = createWeatherService({
    geocoding: outfits.geocoding,
    weather: outfits.weather,
  });

  return {
    mode: outfits.mode,
    weather,
    async loadProfile(): Promise<TodayProfile | null> {
      const active = await activeSession();
      if (!active) return null;
      const runtime = getProfileRuntime();
      const profile = await runtime.profile.getProfile();
      // Foto privada: URL firmada en live; si falla, la portada muestra la inicial.
      const avatarUri = profile.avatarAsset
        ? await runtime.avatarUri(profile.avatarAsset).catch(() => undefined)
        : undefined;
      // Nombre elegido en el registro; si aún no hay, se deriva del email.
      return {
        userId: active.userId,
        name: displayNameFor(profile, active.email),
        city: profile.city,
        ...(avatarUri ? { avatarUri } : {}),
      };
    },
    async listGarments(): Promise<GarmentRef[]> {
      if (!(await activeSession())) return [];
      // El mismo puerto que la pestaña Armario: en live RLS limita a la sesión actual.
      return getWardrobeRuntime().wardrobe.listGarments();
    },
    async listOutfits(): Promise<OutfitRef[]> {
      if (!(await activeSession())) return [];
      return outfits.outfits.listOutfits();
    },
    // En modo demo la card sigue mostrando el último outfit de ejemplo.
    ...(outfits.mode === 'live'
      ? {
          async latestLook(): Promise<TodayLook | null> {
            if (!(await activeSession())) return null;
            return latestLookFromLookbook(getDomainRuntime().domain);
          },
          async resolveGarmentImage(garment: GarmentRef): Promise<string | undefined> {
            if (!garment.imagePath) return undefined;
            // Mismo firmado que usa la pestaña Armario para mostrar la foto de la prenda.
            return getWardrobeRuntime().wardrobe.resolveAsset({
              bucket: 'garment-images',
              path: garment.imagePath,
            });
          },
        }
      : {}),
  };
}
