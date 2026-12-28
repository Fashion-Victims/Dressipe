// QA 24/12 (bloque C, fallo 3): a 15 °C la app mostraba «Templado» y «Capas ligeras
// recomendadas» en vez de «Frío» con abrigo. El umbral de frío vive en el contrato compartido
// `src/contracts/weather` (B y C lo usan igual), así que se documenta aquí el cambio 12 → 16 °C.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { plainSource } from '../ui/plainSource.mjs';
import { isCold, isWarm } from '../../src/contracts/weather/index.ts';
import { weatherAdvice, weatherIcon } from '../../src/features/outfits/whatToWearModel.ts';

const read = (path) => plainSource(readFileSync(new URL('../../src/' + path, import.meta.url), 'utf8'));

const weather = (temperatureC, overrides = {}) => ({
  city: { name: 'Barcelona', latitude: 41.38, longitude: 2.16, countryCode: 'ES' },
  observedAt: '2026-12-24T10:00:00Z',
  temperatureC,
  precipitationMm: 0,
  weatherCode: '3',
  ...overrides,
});

test('15 °C is cold and asks for a coat; 16 °C is already templado', () => {
  // Fallo reportado: 15 °C entraba en «Templado» con el umbral antiguo (< 12).
  assert.equal(isCold(weather(15)), true);
  assert.match(weatherAdvice(weather(15)), /Abrígate/);
  assert.equal(weatherIcon(weather(15)), 'cloudy');

  // Fronteras nuevas: templado entre 16 y 24 °C (incluidos), calor por encima de 24.
  assert.equal(isCold(weather(16)), false, '16 °C ya no es frío');
  assert.equal(isCold(weather(11)), true, 'el frío sigue cubriendo los valores de antes');
  assert.equal(isWarm(weather(24)), false, '24 °C sigue siendo templado');
  assert.equal(isWarm(weather(25)), true);
  assert.equal(isCold(weather(27)), false);

  // Las copias que usan el contrato: «Hoy» pinta «Frío» y el modelo pide abrigo.
  const today = read('features/outfits/TodayScreen.tsx');
  assert.match(today, /if \(isCold\(weather\)\) return 'Frío';/);
  assert.match(weatherAdvice(weather(15)), /capas ligeras/i);
});
