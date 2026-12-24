/**
 * Dominio C: contrato público v1.1 de geocoding y tiempo.
 *
 * Copia estructural del acuerdo de #1 y del manifest 1.1. C no importa código de
 * otros dominios: los datos ajenos (perfil, armario) se describen en sus propios
 * contratos y se sustituyen por dobles locales en el kit (#86).
 */

export const CONTRACT_VERSION = 'v1.1';

export type CityRef = {
  name: string;
  latitude: number;
  longitude: number;
  countryCode?: string;
};

export type WeatherRef = {
  city: CityRef;
  observedAt: string;
  temperatureC: number;
  precipitationMm: number;
  weatherCode: string;
};

export type Failure = { code: string; message: string; retryable: boolean };
export type Result<T> = { ok: true; data: T } | { ok: false; error: Failure };

export class DomainError extends Error {
  code: string;
  retryable: boolean;

  constructor(code: string, message: string, retryable = false) {
    super(message);
    this.name = 'DomainError';
    this.code = code;
    this.retryable = retryable;
  }
}

export function toFailure(error: unknown): Failure {
  if (error instanceof DomainError) {
    return { code: error.code, message: error.message, retryable: error.retryable };
  }
  return {
    code: 'UNEXPECTED',
    message: 'Algo no ha funcionado. Inténtalo de nuevo.',
    retryable: true,
  };
}

export async function result<T>(operation: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await operation() };
  } catch (error) {
    return { ok: false, error: toFailure(error) };
  }
}

export function unwrap<T>(value: Result<T>): T {
  if (value.ok) return value.data;
  throw new DomainError(value.error.code, value.error.message, value.error.retryable);
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function object(value: unknown, message: string): Record<string, unknown> {
  if (!isRecord(value)) throw new DomainError('INVALID_DATA', message);
  return value;
}

export function text(value: unknown, field: string, max = 120): string {
  if (typeof value !== 'string' || value.trim() === '' || value.length > max) {
    throw new DomainError('INVALID_DATA', 'El campo ' + field + ' no es válido.');
  }
  return value.trim();
}

function coordinate(value: unknown, field: string, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    throw new DomainError('INVALID_DATA', 'El campo ' + field + ' no es válido.');
  }
  return value;
}

export function parseCity(value: unknown): CityRef {
  const raw = object(value, 'La ciudad no es válida.');
  const city: CityRef = {
    name: text(raw.name, 'nombre de la ciudad', 120),
    latitude: coordinate(raw.latitude, 'latitud', -90, 90),
    longitude: coordinate(raw.longitude, 'longitud', -180, 180),
  };
  if (raw.countryCode !== undefined && raw.countryCode !== null) {
    city.countryCode = text(raw.countryCode, 'país', 3).toUpperCase();
  }
  return city;
}

export function parseCityQuery(value: unknown): string {
  const query = text(value, 'búsqueda', 80);
  if (query.length < 2) {
    throw new DomainError('INVALID_INPUT', 'Escribe al menos dos letras para buscar una ciudad.');
  }
  return query;
}

export function sameCity(a: CityRef, b: CityRef): boolean {
  return (
    a.name.trim().toLowerCase() === b.name.trim().toLowerCase() &&
    Math.abs(a.latitude - b.latitude) < 1e-6 &&
    Math.abs(a.longitude - b.longitude) < 1e-6
  );
}

export function parseWeather(value: unknown, expectedCity?: CityRef): WeatherRef {
  const raw = object(value, 'Los datos del tiempo no son válidos.');
  const city = parseCity(raw.city);
  if (expectedCity !== undefined && !sameCity(city, expectedCity)) {
    throw new DomainError('INVALID_DATA', 'El tiempo no corresponde a la ciudad solicitada.');
  }
  if (typeof raw.observedAt !== 'string' || !Number.isFinite(Date.parse(raw.observedAt))) {
    throw new DomainError('INVALID_DATA', 'La fecha de observación no es válida.');
  }
  if (
    typeof raw.temperatureC !== 'number' ||
    !Number.isFinite(raw.temperatureC) ||
    raw.temperatureC < -90 ||
    raw.temperatureC > 60
  ) {
    throw new DomainError('INVALID_DATA', 'La temperatura no es válida.');
  }
  if (
    typeof raw.precipitationMm !== 'number' ||
    !Number.isFinite(raw.precipitationMm) ||
    raw.precipitationMm < 0 ||
    raw.precipitationMm > 1000
  ) {
    throw new DomainError('INVALID_DATA', 'La precipitación no es válida.');
  }
  const weatherCode =
    typeof raw.weatherCode === 'number' ? String(raw.weatherCode) : text(raw.weatherCode, 'código', 20);
  return {
    city,
    observedAt: new Date(raw.observedAt).toISOString(),
    temperatureC: raw.temperatureC,
    precipitationMm: raw.precipitationMm,
    weatherCode,
  };
}

const WEATHER_LABELS: Record<string, string> = {
  '0': 'Despejado',
  '1': 'Mayormente despejado',
  '2': 'Parcialmente nublado',
  '3': 'Nublado',
  '45': 'Niebla',
  '48': 'Niebla con escarcha',
  '51': 'Llovizna ligera',
  '53': 'Llovizna',
  '55': 'Llovizna intensa',
  '56': 'Llovizna helada',
  '57': 'Llovizna helada intensa',
  '61': 'Lluvia ligera',
  '63': 'Lluvia',
  '65': 'Lluvia intensa',
  '66': 'Lluvia helada',
  '67': 'Lluvia helada intensa',
  '71': 'Nieve ligera',
  '73': 'Nieve',
  '75': 'Nieve intensa',
  '77': 'Granos de nieve',
  '80': 'Chubascos ligeros',
  '81': 'Chubascos',
  '82': 'Chubascos intensos',
  '85': 'Chubascos de nieve',
  '86': 'Chubascos de nieve intensos',
  '95': 'Tormenta',
  '96': 'Tormenta con granizo',
  '99': 'Tormenta con granizo intenso',
};

export function weatherLabel(code: string): string {
  return WEATHER_LABELS[code] ?? 'Tiempo variable';
}

const RAIN_CODES = new Set([
  '51',
  '53',
  '55',
  '56',
  '57',
  '61',
  '63',
  '65',
  '66',
  '67',
  '80',
  '81',
  '82',
  '95',
  '96',
  '99',
]);

export function isRainy(weather: WeatherRef): boolean {
  return weather.precipitationMm > 0.2 || RAIN_CODES.has(weather.weatherCode);
}

/**
 * Frío por debajo de 16 °C: entre 16 y 24 °C es templado y por encima de 24, calor.
 * Umbral subido de 12 a 16 (QA 24/12): a 15 °C hace falta abrigo, no «Templado».
 */
export function isCold(weather: WeatherRef): boolean {
  return weather.temperatureC < 16;
}

export function isWarm(weather: WeatherRef): boolean {
  return weather.temperatureC > 24;
}

/** Texto para la UI: nunca presenta una estimación como observación real. */
export function describeWeather(weather: WeatherRef): string {
  const temperature = Math.round(weather.temperatureC);
  const rain = isRainy(weather) ? ', con lluvia' : '';
  return weatherLabel(weather.weatherCode) + ' · ' + temperature + ' °C' + rain;
}
