// US-02 (#13): pure logic for the "Tu estilo" onboarding screen (testable in Node).
import {
  COLOR_ORDER,
  STYLE_ORDER,
  isFavoriteColorId,
  isStyleId,
  toFailure,
} from '../../contracts/account/index.ts';
import type {
  CityRef,
  Failure,
  FavoriteColorId,
  ProfileRef,
  ProfileUpdate,
  StyleId,
} from '../../contracts/account/index.ts';
import type { GeocodingPort, ProfilePort } from '../../contracts/account/ports.ts';

export const STYLE_NEXT_ROUTE = '/onboarding/body-photo';
export const CITY_MIN_CHARS = 2;

export type StyleDraft = {
  styles: StyleId[];
  colors: FavoriteColorId[];
  cityQuery: string;
  /** Only set when the user picks a result from searchCities; typed text alone is not a city. */
  city: CityRef | null;
};

export const emptyDraft: StyleDraft = { styles: [], colors: [], cityQuery: '', city: null };

/** Pre-fills the screen when the user comes back to edit; unknown ids are dropped. */
export function draftFromProfile(profile: ProfileRef | null): StyleDraft {
  if (!profile) return emptyDraft;
  return {
    styles: STYLE_ORDER.filter(
      (id): id is StyleId => isStyleId(id) && profile.styleTags.includes(id),
    ),
    colors: COLOR_ORDER.filter(
      (id): id is FavoriteColorId =>
        isFavoriteColorId(id) && (profile.favoriteColors ?? []).includes(id),
    ),
    cityQuery: profile.city?.name ?? '',
    city: profile.city,
  };
}

/** Typing changes the query and forgets the picked city until a new result is chosen. */
export function typeCity(draft: StyleDraft, query: string): StyleDraft {
  return { ...draft, cityQuery: query, city: draft.city?.name === query ? draft.city : null };
}

export function pickCity(draft: StyleDraft, city: CityRef): StyleDraft {
  return { ...draft, city, cityQuery: city.name };
}

export function cityLabel(city: CityRef): string {
  return city.countryCode ? city.name + ', ' + city.countryCode : city.name;
}

export type CitySearch =
  | { status: 'idle' }
  | { status: 'results'; cities: CityRef[] }
  | { status: 'error'; failure: Failure };

/** City search goes through C's weather contract (searchCities); never a free-text city. */
export async function searchCityOptions(
  geocoding: GeocodingPort,
  query: string,
): Promise<CitySearch> {
  if (query.trim().length < CITY_MIN_CHARS) return { status: 'idle' };
  const found = await geocoding.searchCities(query.trim());
  if (!found.ok) return { status: 'error', failure: found.error };
  return { status: 'results', cities: found.data.slice(0, 6) };
}

export function validateDraft(draft: StyleDraft): Failure | null {
  if (draft.styles.length === 0) {
    return {
      code: 'STYLE_REQUIRED',
      message: 'Elige al menos un estilo, o pulsa «Saltar».',
      retryable: false,
    };
  }
  if (draft.cityQuery.trim() && !draft.city) {
    return {
      code: 'CITY_NOT_SELECTED',
      message: 'Elige tu ciudad de la lista de resultados.',
      retryable: false,
    };
  }
  return null;
}

export function toProfileUpdate(draft: StyleDraft): ProfileUpdate {
  return { styleTags: draft.styles, favoriteColors: draft.colors, city: draft.city };
}

export type SaveOutcome = { ok: true; next: string } | { ok: false; failure: Failure };

export async function saveStyle(profile: ProfilePort, draft: StyleDraft): Promise<SaveOutcome> {
  const invalid = validateDraft(draft);
  if (invalid) return { ok: false, failure: invalid };
  try {
    await profile.updateProfile(toProfileUpdate(draft));
    return { ok: true, next: STYLE_NEXT_ROUTE };
  } catch (error) {
    return { ok: false, failure: toFailure(error) };
  }
}
