import { result, unwrap } from './index.ts';
import type { CityRef, Result, WeatherRef } from './index.ts';

/** Puerto interno (excepciones) que implementan el mock y el adaptador real. */
export interface GeocodingPort {
  searchCities(query: string): Promise<CityRef[]>;
}

export interface WeatherPort {
  getWeather(city: CityRef): Promise<WeatherRef>;
}

/** Frontera pública acordada en #1: siempre devuelve Result<T>. */
export interface PublicGeocodingPort {
  searchCities(query: string): Promise<Result<CityRef[]>>;
}

export interface PublicWeatherPort {
  getWeather(city: CityRef): Promise<Result<WeatherRef>>;
}

export function publishGeocodingPort(port: GeocodingPort): PublicGeocodingPort {
  return {
    searchCities: (query) => result(() => port.searchCities(query)),
  };
}

export function publishWeatherPort(port: WeatherPort): PublicWeatherPort {
  return {
    getWeather: (city) => result(() => port.getWeather(city)),
  };
}

export function consumePublicGeocoding(port: PublicGeocodingPort): GeocodingPort {
  return {
    searchCities: async (query) => unwrap(await port.searchCities(query)),
  };
}

export function consumePublicWeather(port: PublicWeatherPort): WeatherPort {
  return {
    getWeather: async (city) => unwrap(await port.getWeather(city)),
  };
}
