import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_MOOD,
  DEFAULT_OCCASION,
  MOOD_OPTIONS,
  OCCASION_OPTIONS,
  validateWardrobeForSuggestions,
  weatherAdvice,
  weatherIcon,
  weatherTitle,
} from '../../src/features/outfits/whatToWearModel.ts';

const base = {
  userId: 'u1',
  imagePath: 'u/1.png',
  colors: [],
  seasons: [],
  styleTags: [],
  tryonable: true,
  status: 'ready',
};

const weather = (overrides = {}) => ({
  city: { name: 'Barcelona', latitude: 41.38, longitude: 2.16, countryCode: 'ES' },
  observedAt: '2026-12-16T10:00:00Z',
  temperatureC: 16,
  precipitationMm: 0,
  weatherCode: '3',
  ...overrides,
});

test('empty wardrobe blocks suggestions with clear message', () => {
  const result = validateWardrobeForSuggestions([]);
  assert.equal(result.hasMinimum, false);
  assert.match(result.message ?? '', /vacío/);
});

test('missing base combination blocks suggestions', () => {
  const result = validateWardrobeForSuggestions([{ ...base, id: '1', category: 'top' }]);
  assert.equal(result.hasMinimum, false);
  assert.match(result.message ?? '', /parte de arriba|vestido/);
});

test('dress counts as valid base combination', () => {
  const result = validateWardrobeForSuggestions([
    { ...base, id: '1', category: 'dress' },
    { ...base, id: '2', category: 'shoes' },
  ]);
  assert.equal(result.hasMinimum, true);
});

test('few ready garments shows warning but allows suggestions', () => {
  const result = validateWardrobeForSuggestions([
    { ...base, id: '1', category: 'top' },
    { ...base, id: '2', category: 'bottom' },
  ]);
  assert.equal(result.hasMinimum, true);
  assert.match(result.message ?? '', /pocas prendas/);
});

test('three base garments with shoes have no warning', () => {
  const result = validateWardrobeForSuggestions([
    { ...base, id: '1', category: 'top' },
    { ...base, id: '2', category: 'bottom' },
    { ...base, id: '3', category: 'shoes' },
  ]);
  assert.equal(result.hasMinimum, true);
  assert.equal(result.message, null);
  assert.deepEqual(result.missing, []);
});

test('archived/non-ready garments are ignored', () => {
  const result = validateWardrobeForSuggestions([
    { ...base, id: '1', category: 'top', status: 'pending' },
    { ...base, id: '2', category: 'bottom', archived: true },
  ]);
  assert.equal(result.hasMinimum, false);
  assert.equal(result.totalReady, 0);
});

test('occasion and mood options match the design and default to casual/comfortable', () => {
  assert.deepEqual(
    OCCASION_OPTIONS.map((option) => option.value),
    ['trabajo', 'cita', 'casual', 'fiesta', 'deporte'],
  );
  assert.deepEqual(
    MOOD_OPTIONS.map((option) => option.value),
    ['comodo', 'audaz', 'elegante'],
  );
  assert.equal(DEFAULT_OCCASION, 'casual');
  assert.equal(DEFAULT_MOOD, 'comodo');
});

test('weather copy and icon adapt to rain, cold and warm conditions', () => {
  assert.equal(weatherTitle(weather({ weatherCode: '3' })), 'Nublado');
  assert.match(weatherAdvice(weather({ precipitationMm: 4 })), /impermeable/);
  assert.equal(weatherIcon(weather({ precipitationMm: 4 })), 'rainy');
  assert.match(weatherAdvice(weather({ temperatureC: 8 })), /Abrígate/);
  assert.equal(weatherIcon(weather({ temperatureC: 8 })), 'cloudy');
  assert.match(weatherAdvice(weather({ temperatureC: 27, weatherCode: '0' })), /ligeras/);
  assert.equal(weatherIcon(weather({ temperatureC: 27, weatherCode: '0' })), 'sunny');
  assert.match(weatherAdvice(weather()), /Capas ligeras/);
});
