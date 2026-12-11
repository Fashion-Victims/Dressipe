// US-02 (#13): "Tu estilo" onboarding — styles, favourite colours and city.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  COLOR_ORDER,
  FAVORITE_COLOR_OPTIONS,
  STYLE_OPTIONS,
  STYLE_ORDER,
  parseProfile,
  parseProfileUpdate,
  toggleOption,
} from '../../src/contracts/account/index.ts';
import { publishGeocodingPort } from '../../src/contracts/weather/ports.ts';
import { createSupabaseAccount } from '../../src/features/account/api.ts';
import { createFakeGeocoding } from '../../src/features/account/doubles.ts';
import { completeProfile } from '../../src/features/account/fixtures.ts';
import { createMockProfile } from '../../src/features/account/mock.ts';
import { mapProfileRow, toProfileRow } from '../../src/features/account/profileApi.ts';
import { createMemorySessionStore } from '../../src/features/account/sessionStoreCore.ts';
import {
  STYLE_NEXT_ROUTE,
  cityLabel,
  draftFromProfile,
  emptyDraft,
  pickCity,
  saveStyle,
  searchCityOptions,
  typeCity,
  validateDraft,
} from '../../src/features/account/styleOnboarding.ts';

const madrid = { name: 'Madrid', latitude: 40.4168, longitude: -3.7038, countryCode: 'ES' };
const newUser = async () => ({
  userId: 'user-new',
  email: 'nueva@example.com',
  accessToken: 't',
  isDemo: false,
});

test('the catalogue matches the mockup: 5 styles and 5 colours with stable ids', () => {
  assert.deepEqual(
    STYLE_OPTIONS.map((option) => option.id),
    ['casual', 'classic', 'sporty', 'boho', 'minimal'],
  );
  assert.deepEqual(
    FAVORITE_COLOR_OPTIONS.map((option) => option.id),
    ['charcoal', 'sage', 'indigo', 'rose', 'sun'],
  );
  for (const option of FAVORITE_COLOR_OPTIONS) assert.match(option.swatch, /^#[0-9A-F]{6}$/);
});

test('toggling keeps the catalogue order and removes a second tap', () => {
  let styles = toggleOption([], 'minimal', STYLE_ORDER);
  styles = toggleOption(styles, 'casual', STYLE_ORDER);
  assert.deepEqual(styles, ['casual', 'minimal']);
  assert.deepEqual(toggleOption(styles, 'casual', STYLE_ORDER), ['minimal']);
  assert.deepEqual(toggleOption(['sun'], 'charcoal', COLOR_ORDER), ['charcoal', 'sun']);
});

test('an existing profile pre-fills the screen and unknown ids are dropped', () => {
  const draft = draftFromProfile({
    ...completeProfile,
    styleTags: ['minimal', 'elegante', 'casual'],
    favoriteColors: ['sage', 'purple'],
  });
  assert.deepEqual(draft.styles, ['casual', 'minimal']);
  assert.deepEqual(draft.colors, ['sage']);
  assert.equal(draft.cityQuery, completeProfile.city.name);
  assert.deepEqual(draft.city, completeProfile.city);
  assert.deepEqual(draftFromProfile(null), emptyDraft);
});

test('typing forgets the picked city until a search result is chosen again', () => {
  const picked = pickCity(emptyDraft, madrid);
  assert.equal(picked.cityQuery, 'Madrid');
  assert.deepEqual(typeCity(picked, 'Madrid').city, madrid);
  assert.equal(typeCity(picked, 'Madri').city, null);
  assert.equal(cityLabel(madrid), 'Madrid, ES');
  assert.equal(cityLabel({ ...madrid, countryCode: undefined }), 'Madrid');
});

test('city search uses searchCities: short queries skip it, accents are ignored', async () => {
  let calls = 0;
  const counting = {
    searchCities: async (query) => {
      calls += 1;
      return createFakeGeocoding().searchCities(query);
    },
  };
  assert.deepEqual(await searchCityOptions(counting, ' b '), { status: 'idle' });
  assert.equal(calls, 0);

  const bar = await searchCityOptions(counting, 'Bar');
  assert.deepEqual(
    bar.cities.map((city) => city.name),
    ['Barcelona'],
  );
  const mala = await searchCityOptions(counting, 'mala');
  assert.deepEqual(
    mala.cities.map((city) => city.name),
    ['Málaga'],
  );
  assert.deepEqual(await searchCityOptions(counting, 'Atlantis'), {
    status: 'results',
    cities: [],
  });
});

test('the offline demo finds cities on every continent', async () => {
  const geocoding = createFakeGeocoding();
  for (const [query, expected] of [
    ['cop', 'Copenhagen, DK'],
    ['new y', 'New York, US'],
    ['sao', 'São Paulo, BR'],
    ['bogota', 'Bogotá, CO'],
    ['nair', 'Nairobi, KE'],
    ['tok', 'Tokyo, JP'],
    ['syd', 'Sydney, AU'],
  ]) {
    const found = await searchCityOptions(geocoding, query);
    assert.deepEqual(found.cities.map(cityLabel), [expected], query);
  }
});

test('city search works through C public weather contract and reports its failures', async () => {
  const many = Array.from({ length: 9 }, (_, i) => ({ ...madrid, name: 'Madrid ' + i }));
  const fromC = publishGeocodingPort({ searchCities: async () => many });
  const found = await searchCityOptions(fromC, 'Madrid');
  assert.equal(found.status, 'results');
  assert.equal(found.cities.length, 6);

  const failing = await searchCityOptions(createFakeGeocoding({ fail: true }), 'Madrid');
  assert.equal(failing.status, 'error');
  assert.equal(failing.failure.retryable, true);
});

test('validation: at least one style, and a typed city must come from the results', () => {
  assert.equal(validateDraft(emptyDraft).code, 'STYLE_REQUIRED');
  const styled = { ...emptyDraft, styles: ['casual'] };
  assert.equal(validateDraft(styled), null);
  assert.equal(validateDraft(typeCity(styled, 'Madri')).code, 'CITY_NOT_SELECTED');
  assert.equal(validateDraft(pickCity(styled, madrid)), null);
});

test('a new user saves styles, colours and city, then goes to the body photo step', async () => {
  const profile = createMockProfile({ session: newUser });
  const draft = pickCity(
    { ...emptyDraft, styles: ['boho', 'minimal'], colors: ['rose', 'sun'] },
    madrid,
  );
  const outcome = await saveStyle(profile, draft);
  assert.deepEqual(outcome, { ok: true, next: STYLE_NEXT_ROUTE });
  assert.equal(STYLE_NEXT_ROUTE, '/onboarding/body-photo');

  const saved = await profile.getProfile();
  assert.equal(saved.userId, 'user-new');
  assert.deepEqual(saved.styleTags, ['boho', 'minimal']);
  assert.deepEqual(saved.favoriteColors, ['rose', 'sun']);
  assert.deepEqual(saved.city, madrid);
  assert.equal(saved.consent, null);
});

test('invalid drafts are not sent and save errors are shown as retryable', async () => {
  let updates = 0;
  const spy = createMockProfile({ session: newUser });
  const counting = { ...spy, updateProfile: (u) => (updates++, spy.updateProfile(u)) };
  const invalid = await saveStyle(counting, emptyDraft);
  assert.equal(invalid.ok, false);
  assert.equal(invalid.failure.code, 'STYLE_REQUIRED');
  assert.equal(updates, 0);

  const down = await saveStyle(createMockProfile({ scenario: 'error' }), {
    ...emptyDraft,
    styles: ['casual'],
  });
  assert.equal(down.ok, false);
  assert.equal(down.failure.code, 'UNAVAILABLE');
  assert.equal(down.failure.retryable, true);
});

test('favoriteColors is an additive v1.1 field: validated, optional and limited', () => {
  assert.deepEqual(parseProfileUpdate({ favoriteColors: ['Sage', 'sage', 'rose'] }), {
    favoriteColors: ['sage', 'rose'],
  });
  assert.throws(
    () => parseProfileUpdate({ favoriteColors: Array.from({ length: 13 }, (_, i) => 'c' + i) }),
    { code: 'INVALID_DATA' },
  );
  const v1 = parseProfile({ ...completeProfile, favoriteColors: undefined });
  assert.deepEqual(v1.favoriteColors, []);
});

test('Supabase adapters read and write favorite_colors', async () => {
  assert.deepEqual(toProfileRow({ styleTags: ['casual'], favoriteColors: ['sun'] }), {
    style_tags: ['casual'],
    favorite_colors: ['sun'],
  });
  const row = {
    id: 'p1',
    user_id: 'u1',
    style_tags: ['casual'],
    favorite_colors: ['indigo'],
    city: null,
    body_photo_path: null,
    consent: null,
  };
  assert.deepEqual(mapProfileRow(row, 'u1').favoriteColors, ['indigo']);

  const urls = [];
  const store = createMemorySessionStore();
  await store.setItem(
    'dressipe:account:session',
    JSON.stringify({ userId: 'u1', email: 'a@b.co', accessToken: 'jwt' }),
  );
  const account = createSupabaseAccount({
    url: 'https://demo-project.supabase.co',
    publishableKey: 'k',
    sessionStore: store,
    fetcher: async (url) => {
      urls.push(String(url));
      return new Response(JSON.stringify([row]), { status: 200 });
    },
  });
  assert.deepEqual((await account.getProfile()).favoriteColors, ['indigo']);
  assert.match(urls[0], /select=[^&]*favorite_colors/);
});

test('the migration adds favorite_colors with a default and size limits', () => {
  const sql = readFileSync(
    new URL(
      '../../supabase/migrations/20261211110000_a_profiles_favorite_colors.sql',
      import.meta.url,
    ),
    'utf8',
  );
  assert.match(sql, /add column if not exists favorite_colors text\[\] not null default '\{\}'/);
  assert.match(sql, /cardinality\(favorite_colors\) <= 12/);
  assert.match(sql, /cardinality\(style_tags\) <= 12/);
  assert.doesNotMatch(sql, /disable row level security|drop policy/i);
});
