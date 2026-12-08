import { weatherSource } from '../../../../extensions/api/v1/services/weather.js';
import type { WeatherCondition, WeatherReport } from '../../../../extensions/api/v1/types.js';
import { formatsLocale, t } from '../../../../shared/i18n/index.js';
import type { Source } from '../../core/live.js';

export const weatherNews: Source = changed => {
  const source = weatherSource();
  const unwatch = source.watch(() => changed());
  void source.current().then(changed);
  return unwatch;
};

export const latestWeather = (): WeatherReport | null => weatherSource().latest;

const ICONS: Record<WeatherCondition, [string, string]> = {
  clear: ['weather-clear-symbolic', 'weather-clear-night-symbolic'],
  clouds: ['weather-few-clouds-symbolic', 'weather-few-clouds-night-symbolic'],
  fog: ['weather-fog-symbolic', 'weather-fog-symbolic'],
  drizzle: ['weather-showers-scattered-symbolic', 'weather-showers-scattered-symbolic'],
  rain: ['weather-showers-symbolic', 'weather-showers-symbolic'],
  snow: ['weather-snow-symbolic', 'weather-snow-symbolic'],
  storm: ['weather-storm-symbolic', 'weather-storm-symbolic'],
};

export const weatherIcon = (condition: WeatherCondition, daytime: boolean) => ICONS[condition][daytime ? 0 : 1];

const CONDITIONS: Record<WeatherCondition, string> = {
  clear: 'widgets-weather-clear',
  clouds: 'widgets-weather-clouds',
  fog: 'widgets-weather-fog',
  drizzle: 'widgets-weather-drizzle',
  rain: 'widgets-weather-rain',
  snow: 'widgets-weather-snow',
  storm: 'widgets-weather-storm',
};

export const conditionText = (condition: WeatherCondition) => t(CONDITIONS[condition]);

const FAHRENHEIT_REGIONS = new Set(['US', 'LR', 'MM', 'BS', 'BZ', 'KY', 'PW']);

export function degrees(celsius: number): string {
  const fahrenheit = FAHRENHEIT_REGIONS.has(new Intl.Locale(formatsLocale()).maximize().region ?? '');
  const shown = Math.round(fahrenheit ? celsius * 9 / 5 + 32 : celsius);
  return `${shown < 0 ? '−' : ''}${Math.abs(shown)}°`;
}
