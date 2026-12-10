import GLib from 'gi://GLib';

import { t } from '../../../../shared/i18n/index.js';
import { daysBetween } from '../../core/format.js';

const DAY_FROM = 7;
const DAY_UNTIL = 19;

export function offsetHours(zone: string, now: number): number {
  const there = GLib.TimeZone.new_identifier(zone)!;
  const here = GLib.TimeZone.new_local();
  const seconds = Math.floor(now / 1000);
  const offset = (tz: GLib.TimeZone) => tz.get_offset(tz.find_interval(GLib.TimeType.UNIVERSAL, seconds));
  return (offset(there) - offset(here)) / 3600;
}

const hoursText = (hours: number) => {
  const whole = Math.abs(hours);
  return Number.isInteger(whole) ? `${whole}` : whole.toFixed(1);
};

/** How far ahead or behind a zone is, short: `+6`, `−1.5` or `Local`. */
export function offsetText(hours: number): string {
  if (hours === 0) return t('widgets-world-clocks-same');
  return `${hours > 0 ? '+' : '−'}${hoursText(hours)}`;
}

/** The same in words, with the day when it's another one there, such as `Tomorrow, 9 h ahead`. */
export function offsetWords(zone: string, now: Date): string {
  const hours = offsetHours(zone, now.getTime());
  const shift = hours === 0 ? t('widgets-world-clocks-same')
    : t(hours > 0 ? 'widgets-world-clocks-ahead' : 'widgets-world-clocks-behind', { hours: hoursText(hours) });
  const days = daysBetween(now, new Date(now.getTime() + hours * 3_600_000));
  if (!days) return shift;
  return t('widgets-world-clocks-day', { day: t(days > 0 ? 'widgets-tomorrow' : 'widgets-yesterday'), shift });
}

function hourIn(zone: string, now: Date): number {
  return Number(new Intl.DateTimeFormat('en', { hour: 'numeric', hourCycle: 'h23', timeZone: zone }).format(now));
}

export function daytimeIn(zone: string, now: Date): boolean {
  const hour = hourIn(zone, now);
  return hour >= DAY_FROM && hour < DAY_UNTIL;
}
