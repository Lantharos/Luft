import Gio from 'gi://Gio';

import { formatsLocale, t } from '../../../shared/i18n/index.js';

const formatters = new Map<string, Intl.DateTimeFormat>();
let interfaceSettings: Gio.Settings | null = null;

export const DAY_MS = 86_400_000;

export function twelveHour(): boolean {
  interfaceSettings ??= new Gio.Settings({ schema_id: 'org.gnome.desktop.interface' });
  return interfaceSettings.get_string('clock-format') === '12h';
}

export function formatter(options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const locale = formatsLocale();
  const key = `${locale}${JSON.stringify(options)}`;
  let found = formatters.get(key);
  if (!found) formatters.set(key, found = new Intl.DateTimeFormat(locale, options));
  return found;
}

export function timeOf(date: Date, zone?: string, seconds = false): string {
  const twelve = twelveHour();
  return formatter({
    hour: twelve ? 'numeric' : '2-digit', minute: '2-digit', ...seconds ? { second: '2-digit' } : {},
    hourCycle: twelve ? 'h12' : 'h23', ...zone ? { timeZone: zone } : {},
  }).format(date);
}

/** The time without its day period, and the period, such as `10:12` and `PM`, for clocks that set the period smaller. */
export function clockOf(date: Date): { time: string; period: string } {
  const twelve = twelveHour();
  const parts = formatter({ hour: twelve ? 'numeric' : '2-digit', minute: '2-digit', hourCycle: twelve ? 'h12' : 'h23' }).formatToParts(date);
  const period = parts.find(part => part.type === 'dayPeriod')?.value ?? '';
  const time = parts.filter(part => part.type !== 'dayPeriod').map(part => part.value).join('').trim();
  return { time, period };
}

export function hourOf(date: Date): string {
  const twelve = twelveHour();
  return formatter({ hour: twelve ? 'numeric' : '2-digit', hourCycle: twelve ? 'h12' : 'h23' }).format(date);
}

export const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());

export function daysBetween(from: Date, to: Date): number {
  return Math.round((startOfDay(to).getTime() - startOfDay(from).getTime()) / DAY_MS);
}

export function dayOf(date: Date, now = new Date()): string {
  const days = daysBetween(now, date);
  if (days === 0) return t('widgets-today');
  if (days === 1) return t('widgets-tomorrow');
  if (days > 1 && days < 7) return formatter({ weekday: 'long' }).format(date);
  return formatter({ weekday: 'short', day: 'numeric', month: 'short' }).format(date);
}

export function lengthOf(milliseconds: number): string {
  const minutes = Math.max(0, Math.round(milliseconds / 60_000));
  const hours = Math.floor(minutes / 60);
  if (!hours) return t('widgets-minutes', { minutes });
  return minutes % 60 ? t('widgets-hours-minutes', { hours, minutes: minutes % 60 }) : t('widgets-hours', { hours });
}
