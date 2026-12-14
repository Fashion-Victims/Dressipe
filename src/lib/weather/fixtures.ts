import type { CityRef, Failure, WeatherRef } from '../../contracts/weather/index.ts';

/** Datos sintéticos de C: ninguna llamada real ni credencial compartida. */

export const fixtureCities: CityRef[] = [
  { name: 'Barcelona', latitude: 41.3874, longitude: 2.1686, countryCode: 'ES' },
  { name: 'Girona', latitude: 41.9794, longitude: 2.8214, countryCode: 'ES' },
  { name: 'Madrid', latitude: 40.4168, longitude: -3.7038, countryCode: 'ES' },
  { name: 'Roses', latitude: 42.2619, longitude: 3.1765, countryCode: 'ES' },
];

export const fixtureWeather: WeatherRef = {
  city: fixtureCities[0],
  observedAt: '2026-12-10T12:00:00Z',
  temperatureC: 14,
  precipitationMm: 0,
  weatherCode: '3',
};

export const rainyWeather: WeatherRef = {
  city: fixtureCities[0],
  observedAt: '2026-12-10T12:00:00Z',
  temperatureC: 11,
  precipitationMm: 4.2,
  weatherCode: '61',
};

export const warmWeather: WeatherRef = {
  city: fixtureCities[0],
  observedAt: '2026-07-10T12:00:00Z',
  temperatureC: 27,
  precipitationMm: 0,
  weatherCode: '0',
};

export const weatherFailure: Failure = {
  code: 'WEATHER_UNAVAILABLE',
  message: 'No se ha podido consultar el tiempo. Inténtalo de nuevo.',
  retryable: true,
};
