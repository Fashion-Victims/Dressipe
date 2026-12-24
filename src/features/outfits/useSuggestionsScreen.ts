import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DomainError } from '../../contracts/outfits/index.ts';
import type {
  GarmentRef,
  OutfitDraft,
  OutfitRef,
  OutfitSuggestion,
  SuggestOutfitsRequest,
} from '../../contracts/outfits/index.ts';
import type { CityRef, WeatherRef } from '../../contracts/weather/index.ts';
import { createWeatherService } from '../../lib/weather/index.ts';
import type { WeatherSnapshot } from '../../lib/weather/index.ts';
import { createFixtureWeather } from '../../lib/weather/mock.ts';
import { DEMO_USER, fixtureCities, fixtureGarments } from './fixtures.ts';
import { resolveGarmentImages } from './garmentImages.ts';
import { createFixtureOutfits } from './mock.ts';
import { suggestOutfits as deterministicSuggestions } from './suggest.ts';
import type { SuggestInput } from './suggest.ts';
import {
  MAX_PROPOSALS,
  buildSuggestionCards,
  insufficientCopy,
  mergeRegenerated,
  normalizeSuggestions,
  resolveMood,
  resolveOccasion,
  type InsufficientReason,
  type SelectorOption,
  type SuggestionCard,
  type SuggestionParams,
  type SuggestionSource,
} from './suggestionsModel.ts';
import { loadWeatherState } from './useWhatToWear.ts';
import type { WeatherUiState } from './useWhatToWear.ts';
import { possibleLookCount, validateWardrobeForSuggestions } from './whatToWearModel.ts';
import type { WardrobeReadiness } from './whatToWearModel.ts';

export type OutfitsMode = 'fixture' | 'live';

export type SuggestionsProfile = { userId: string; city: CityRef | null };

export type SuggestionsDeps = {
  mode: OutfitsMode;
  loadProfile: () => Promise<SuggestionsProfile | null>;
  listGarments: () => Promise<GarmentRef[]>;
  suggestOutfits: (request: SuggestOutfitsRequest) => Promise<OutfitSuggestion[]>;
  saveOutfit: (draft: OutfitDraft) => Promise<OutfitRef>;
  getWeather: (city: CityRef) => Promise<WeatherSnapshot>;
  getLastWeather: (city: CityRef) => Promise<WeatherSnapshot | null>;
  /** URL mostrable de una prenda cuya imagen es una ruta de Storage (B la firma). */
  resolveGarmentImage?: (garment: GarmentRef) => Promise<string | undefined>;
  /** Motor determinista local; sustituible en pruebas. Por defecto, `suggest.ts`. */
  fallback?: (input: SuggestInput) => OutfitSuggestion[];
};

export type SuggestionsContext = {
  profile: SuggestionsProfile | null;
  /** Solo prendas propias; la vista vuelve a exigir ready y no archivadas. */
  garments: GarmentRef[];
  readiness: WardrobeReadiness;
  weather: WeatherUiState;
  occasion: SelectorOption;
  mood: SelectorOption;
};

export type SuggestionsOutcome =
  | { status: 'insufficient'; reason: InsufficientReason; message: string }
  | { status: 'error'; message: string; retryable: boolean }
  | {
      status: 'ready';
      suggestions: OutfitSuggestion[];
      source: SuggestionSource;
      fallbackReason: string | null;
    };

export type SuggestionsScreenData = {
  context: SuggestionsContext;
  outcome: SuggestionsOutcome;
  /** URLs mostrables (firmadas en live) de las prendas que salen en las propuestas; vacías en fixture. */
  garmentImages: Record<string, string>;
};

export type SuggestionsScreenState =
  | {
      status: 'loading';
      mode: OutfitsMode;
      /** Nº real de looks que se van a crear, cuando el armario ya está cargado. */
      looks?: number;
    }
  | { status: 'error'; message: string; retry: () => void; mode: OutfitsMode }
  | {
      status: 'ready';
      mode: OutfitsMode;
      context: SuggestionsContext;
      outcome: SuggestionsOutcome;
      garmentImages: Record<string, string>;
      cards: SuggestionCard[];
      regenerating: boolean;
      round: number;
      regenerate: () => void;
      retry: () => void;
      saveSuggestion: (card: SuggestionCard) => Promise<OutfitRef>;
    };

export function toMessage(error: unknown): string {
  if (error instanceof DomainError) return error.message;
  if (
    error &&
    typeof error === 'object' &&
    'message' in error &&
    typeof (error as { message: unknown }).message === 'string'
  ) {
    return (error as { message: string }).message;
  }
  return 'No se ha podido cargar la pantalla. Inténtalo de nuevo.';
}

export function createFixtureSuggestionsDeps(
  overrides: Partial<SuggestionsDeps> = {},
): SuggestionsDeps {
  const weatherPort = createFixtureWeather();
  const weather = createWeatherService({ geocoding: weatherPort, weather: weatherPort });
  const outfits = createFixtureOutfits({
    garments: fixtureGarments,
    weather: weatherPort,
    city: fixtureCities[0],
  });
  return {
    mode: 'fixture',
    getWeather: (city) => weather.getWeather(city),
    getLastWeather: (city) => weather.getLastWeather(city),
    async loadProfile() {
      return { userId: DEMO_USER, city: fixtureCities[0] ?? null };
    },
    async listGarments() {
      return fixtureGarments.map((garment) => ({ ...garment }));
    },
    suggestOutfits: (request) => outfits.suggestOutfits(request),
    saveOutfit: (draft) => outfits.saveOutfit(draft),
    ...overrides,
  };
}

/** Perfil y prendas propias: se cargan primero para poder mostrar el nº real de looks. */
export type OwnWardrobe = { profile: SuggestionsProfile | null; garments: GarmentRef[] };

export async function loadOwnWardrobe(deps: SuggestionsDeps): Promise<OwnWardrobe> {
  const [profile, allGarments] = await Promise.all([deps.loadProfile(), deps.listGarments()]);
  // Los dobles pueden devolver prendas de otros usuarios: C solo cuenta las propias.
  const garments = profile
    ? allGarments.filter((garment) => garment.userId === profile.userId)
    : allGarments;
  return { profile, garments };
}

export async function loadSuggestionsContext(
  deps: SuggestionsDeps,
  params: SuggestionParams = {},
  wardrobe?: OwnWardrobe,
): Promise<SuggestionsContext> {
  const { profile, garments } = wardrobe ?? (await loadOwnWardrobe(deps));
  const weather = await loadWeatherState(deps, profile?.city ?? null);
  return {
    profile,
    garments,
    readiness: validateWardrobeForSuggestions(garments),
    weather,
    occasion: resolveOccasion(params.occasion),
    mood: resolveMood(params.mood),
  };
}

/**
 * Firmado de las fotos que la vista va a pintar: solo las prendas que acaban en las
 * propuestas (máx. 3 looks), no el armario entero. En live `imagePath` es una ruta de
 * Storage; en fixture el puerto no existe y el mapa queda vacío.
 */
export async function resolveSuggestionImages(
  deps: Pick<SuggestionsDeps, 'resolveGarmentImage'>,
  outcome: SuggestionsOutcome,
  garments: GarmentRef[],
): Promise<Record<string, string>> {
  if (outcome.status !== 'ready') return {};
  const used = new Set(outcome.suggestions.flatMap((suggestion) => suggestion.garmentIds));
  return resolveGarmentImages(
    deps.resolveGarmentImage,
    garments.filter((garment) => used.has(garment.id)),
  );
}

/** Never ask for or show more looks than the wardrobe can combine (1 top + 1 bottom = 1 look). */
export function maxLooksFor(context: Pick<SuggestionsContext, 'garments'>): number {
  return Math.max(1, Math.min(MAX_PROPOSALS, possibleLookCount(context.garments)));
}

export function buildSuggestRequest(context: SuggestionsContext): SuggestOutfitsRequest {
  const request: SuggestOutfitsRequest = {
    occasion: context.occasion.label,
    limit: maxLooksFor(context),
  };
  if (context.profile?.city) request.city = context.profile.city;
  return request;
}

function fallbackWeather(context: SuggestionsContext): WeatherRef | undefined {
  if (context.weather.status === 'ready') return context.weather.weather;
  if (context.weather.status === 'error') return context.weather.fallback?.weather;
  return undefined;
}

/**
 * Pide propuestas al puerto principal (IA/adaptador real o mock). Si falla, responde con
 * prendas inválidas o la IA no está configurada, usa el motor determinista local como
 * respaldo y lo indica en `source`/`fallbackReason`. Un armario insuficiente nunca es un
 * error genérico: se devuelve como estado `insufficient`.
 */
export async function requestSuggestions(
  deps: SuggestionsDeps,
  context: SuggestionsContext,
): Promise<SuggestionsOutcome> {
  if (!context.readiness.hasMinimum) {
    const reason: InsufficientReason =
      context.readiness.totalReady === 0 ? 'empty' : 'missing-base';
    return {
      status: 'insufficient',
      reason,
      message: insufficientCopy(reason, context.readiness.message).message,
    };
  }

  const userId = context.profile?.userId;
  const limit = maxLooksFor(context);
  let primaryError: unknown = null;
  let fallbackReason: string | null = null;

  try {
    const raw = await deps.suggestOutfits(buildSuggestRequest(context));
    if (!Array.isArray(raw)) {
      // Respuesta mal formada: se descarta y se intenta el respaldo determinista.
      fallbackReason = 'INVALID_RESPONSE';
    } else if (raw.length === 0) {
      return {
        status: 'insufficient',
        reason: 'no-combinations',
        message: insufficientCopy('no-combinations').message,
      };
    } else {
      const normalized = normalizeSuggestions(raw, context.garments, {
        limit,
        userId,
      });
      if (normalized.length > 0) {
        return {
          status: 'ready',
          suggestions: normalized,
          source: 'engine',
          fallbackReason: null,
        };
      }
      // La respuesta solo traía prendas ajenas, archivadas, pendientes o desconocidas.
      fallbackReason = 'INVALID_RESPONSE';
    }
  } catch (error) {
    if (error instanceof DomainError && error.code === 'INSUFFICIENT_WARDROBE') {
      return {
        status: 'insufficient',
        reason: 'no-combinations',
        message: insufficientCopy('no-combinations', error.message).message,
      };
    }
    primaryError = error;
    fallbackReason = error instanceof DomainError ? error.code : 'AI_UNAVAILABLE';
  }

  const fallback = deps.fallback ?? deterministicSuggestions;
  const weather = fallbackWeather(context);
  let fallbackRaw: OutfitSuggestion[];
  try {
    fallbackRaw = fallback({
      garments: context.garments,
      occasion: context.occasion.label,
      ...(weather ? { weather } : {}),
      limit,
    });
  } catch {
    fallbackRaw = [];
  }
  const fallbackNormalized = normalizeSuggestions(fallbackRaw, context.garments, {
    limit,
    userId,
  });
  if (fallbackNormalized.length > 0) {
    return {
      status: 'ready',
      suggestions: fallbackNormalized,
      source: 'fallback',
      fallbackReason,
    };
  }
  return {
    status: 'error',
    message: primaryError
      ? toMessage(primaryError)
      : 'No se han podido generar propuestas. Inténtalo de nuevo.',
    retryable: true,
  };
}

export async function loadSuggestionsScreenData(
  deps: SuggestionsDeps,
  params: SuggestionParams = {},
): Promise<SuggestionsScreenData> {
  const context = await loadSuggestionsContext(deps, params);
  const outcome = await requestSuggestions(deps, context);
  const garmentImages = await resolveSuggestionImages(deps, outcome, context.garments);
  return { context, outcome, garmentImages };
}

export function saveSuggestionCard(deps: SuggestionsDeps, card: SuggestionCard): Promise<OutfitRef> {
  return deps.saveOutfit({
    garmentIds: [...card.garmentIds],
    occasion: card.occasion,
    explanation: card.explanation,
  });
}

export function cardsForOutcome(
  context: SuggestionsContext,
  outcome: SuggestionsOutcome,
): SuggestionCard[] {
  if (outcome.status !== 'ready') return [];
  return buildSuggestionCards(outcome.suggestions, context.garments, {
    occasionLabel: context.occasion.label,
    moodLabel: context.mood.label,
    userId: context.profile?.userId,
  });
}

type InternalState =
  | { status: 'loading'; looks: number }
  | { status: 'error'; message: string }
  | {
      status: 'ready';
      context: SuggestionsContext;
      outcome: SuggestionsOutcome;
      garmentImages: Record<string, string>;
      regenerating: boolean;
      round: number;
    };

type LoadedState = { version: number; state: InternalState };

export function useSuggestionsScreen(
  deps?: SuggestionsDeps,
  params?: SuggestionParams,
): SuggestionsScreenState {
  const resolved = useMemo(() => deps ?? createFixtureSuggestionsDeps(), [deps]);
  const occasionParam = typeof params?.occasion === 'string' ? params.occasion : params?.occasion?.[0];
  const moodParam = typeof params?.mood === 'string' ? params.mood : params?.mood?.[0];
  const [version, setVersion] = useState(0);
  const [loaded, setLoaded] = useState<LoadedState | null>(null);
  const loadedRef = useRef<LoadedState | null>(null);
  const requestRef = useRef(0);

  const retry = useCallback(() => {
    setVersion((value) => value + 1);
  }, []);

  useEffect(() => {
    let active = true;
    const requestId = ++requestRef.current;
    const publish = (next: InternalState) => {
      if (!active || requestRef.current !== requestId) return;
      const entry: LoadedState = { version, state: next };
      loadedRef.current = entry;
      setLoaded(entry);
    };
    void (async () => {
      const wardrobe = await loadOwnWardrobe(resolved);
      if (!active || requestRef.current !== requestId) return;
      // El nº real de looks se conoce pronto: la carga nunca promete 3 si solo caben 2.
      publish({ status: 'loading', looks: maxLooksFor(wardrobe) });
      const context = await loadSuggestionsContext(
        resolved,
        { occasion: occasionParam, mood: moodParam },
        wardrobe,
      );
      if (!active || requestRef.current !== requestId) return;
      const outcome = await requestSuggestions(resolved, context);
      // Solo las fotos de las prendas que salen en las tarjetas (viven en Storage en live).
      const garmentImages = await resolveSuggestionImages(resolved, outcome, context.garments);
      publish({ status: 'ready', context, outcome, garmentImages, regenerating: false, round: 0 });
    })().catch((error) => {
      publish({ status: 'error', message: toMessage(error) });
    });
    return () => {
      active = false;
    };
  }, [resolved, version, occasionParam, moodParam]);

  const regenerate = useCallback(() => {
    const entry = loadedRef.current;
    if (!entry || entry.state.status !== 'ready' || entry.state.regenerating) return;
    const current = entry.state;
    const requestId = ++requestRef.current;
    const nextRound = current.round + 1;
    const started: LoadedState = {
      version: entry.version,
      state: { ...current, regenerating: true, round: nextRound },
    };
    loadedRef.current = started;
    setLoaded(started);
    void requestSuggestions(resolved, current.context)
      .then(async (outcome) => {
        if (requestRef.current !== requestId) return;
        const latest = loadedRef.current;
        if (!latest || latest.state.status !== 'ready') return;
        let nextOutcome = outcome;
        if (outcome.status === 'ready' && latest.state.outcome.status === 'ready') {
          nextOutcome = {
            ...outcome,
            suggestions: mergeRegenerated(
              latest.state.outcome.suggestions,
              outcome.suggestions,
              nextRound,
            ),
          };
        }
        // Las propuestas nuevas pueden nombrar otras prendas: se firman solo las que faltan.
        const garmentImages = {
          ...latest.state.garmentImages,
          ...(await resolveSuggestionImages(resolved, nextOutcome, latest.state.context.garments)),
        };
        const next: LoadedState = {
          version: latest.version,
          state: { ...latest.state, outcome: nextOutcome, garmentImages, regenerating: false },
        };
        loadedRef.current = next;
        setLoaded(next);
      })
      .catch((error) => {
        if (requestRef.current !== requestId) return;
        const latest = loadedRef.current;
        if (!latest || latest.state.status !== 'ready') return;
        const next: LoadedState = {
          version: latest.version,
          state: {
            ...latest.state,
            outcome: { status: 'error', message: toMessage(error), retryable: true },
            regenerating: false,
          },
        };
        loadedRef.current = next;
        setLoaded(next);
      });
  }, [resolved]);

  const saveSuggestion = useCallback(
    (card: SuggestionCard) => saveSuggestionCard(resolved, card),
    [resolved],
  );

  if (!loaded || loaded.version !== version) {
    return { status: 'loading', mode: resolved.mode };
  }
  if (loaded.state.status === 'error') {
    return { status: 'error', message: loaded.state.message, retry, mode: resolved.mode };
  }
  if (loaded.state.status === 'loading') {
    return { status: 'loading', mode: resolved.mode, looks: loaded.state.looks };
  }
  const state = loaded.state;
  return {
    status: 'ready',
    mode: resolved.mode,
    context: state.context,
    outcome: state.outcome,
    garmentImages: state.garmentImages,
    cards: cardsForOutcome(state.context, state.outcome),
    regenerating: state.regenerating,
    round: state.round,
    regenerate,
    retry,
    saveSuggestion,
  };
}
