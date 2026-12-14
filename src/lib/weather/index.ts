export {
  CONTRACT_VERSION,
  DomainError,
  describeWeather,
  isCold,
  isRainy,
  isWarm,
  parseCity,
  parseCityQuery,
  parseWeather,
  result,
  sameCity,
  unwrap,
  weatherLabel,
} from '../../contracts/weather/index.ts';
export type { CityRef, Failure, Result, WeatherRef } from '../../contracts/weather/index.ts';
export type {
  GeocodingPort,
  PublicGeocodingPort,
  PublicWeatherPort,
  WeatherPort,
} from '../../contracts/weather/ports.ts';
export {
  consumePublicGeocoding,
  consumePublicWeather,
  publishGeocodingPort,
  publishWeatherPort,
} from '../../contracts/weather/ports.ts';
export {
  OPEN_METEO_FORECAST_URL,
  OPEN_METEO_GEOCODING_URL,
  createOpenMeteo,
  createOpenMeteoGeocoding,
  createOpenMeteoWeather,
} from './openMeteo.ts';
export type { OpenMeteoConfig } from './openMeteo.ts';
export { createFixtureWeather } from './mock.ts';
export type { FixtureWeather, FixtureWeatherOptions, WeatherScenario } from './mock.ts';
export { fixtureCities, fixtureWeather, rainyWeather, warmWeather, weatherFailure } from './fixtures.ts';
export {
  createMemoryWeatherCache,
  createWeatherService,
  isWeatherUnavailable,
  weatherCacheKey,
} from './service.ts';
export type { WeatherCacheStore, WeatherService, WeatherServiceOptions, WeatherSnapshot } from './service.ts';
