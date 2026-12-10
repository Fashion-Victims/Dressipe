/**
 * Local doubles of services A consumes from other domains. They follow the
 * v1.1 agreement in #1, not another participant's code.
 */
import { DomainError, result } from '../../contracts/account/index.ts';
import type { CityRef } from '../../contracts/account/index.ts';
import type { GeocodingPort } from '../../contracts/account/ports.ts';
import { fixtureCities } from './fixtures.ts';

const fold = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

export type FakeGeocodingOptions = { cities?: CityRef[]; fail?: boolean };

/** Double of C's searchCities(query) → CityRef[]. */
export function createFakeGeocoding(options: FakeGeocodingOptions = {}): GeocodingPort {
  const cities = options.cities ?? fixtureCities;
  return {
    searchCities: (query) =>
      result(async () => {
        if (options.fail) {
          throw new DomainError('UNAVAILABLE', 'No se ha podido buscar la ciudad.', true);
        }
        const needle = fold(query);
        if (needle.length < 2) return [];
        return cities.filter((city) => fold(city.name).startsWith(needle));
      }),
  };
}
