import { describeWeather, isRainy, weatherLabel } from '../contracts/weather/index.ts';
import type { WeatherRef } from '../contracts/weather/index.ts';
import { getLanguage, t } from './translate.ts';

/** `describeWeather` in the app language. */
export function weatherText(weather: WeatherRef): string {
  if (getLanguage() === 'es') return describeWeather(weather);
  const rain = isRainy(weather) ? t(', con lluvia') : '';
  const temperature = Math.round(weather.temperatureC);
  return t(weatherLabel(weather.weatherCode)) + ' · ' + temperature + ' °C' + rain;
}
