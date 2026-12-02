import GLib from 'gi://GLib';

import type { CalendarEvent } from '../../../shared/calendar/events.js';
import { t } from '../../../shared/i18n/index.js';
import { formatLongDate, formatTime } from '../../../shared/time/dateUtils.js';
import { dayNumber, dayOf } from '../../../shared/time/days.js';

const local = (date: Date) => GLib.DateTime.new_from_unix_local(Math.floor(date.getTime() / 1000));

export const sameDay = (a: Date, b: Date) => dayNumber(dayOf(a)) === dayNumber(dayOf(b));

/** When an event happens, as people read it on `day`: its hours, or all day. */
export function hoursOf(event: CalendarEvent, day: Date): string {
  if (event.allDay) return t('calendar-all-day');
  const start = sameDay(event.start, day) ? formatTime(local(event.start)) : null;
  const end = sameDay(event.end, day) ? formatTime(local(event.end)) : null;
  if (start && event.end.getTime() === event.start.getTime()) return start;
  if (start && end) return t('calendar-event-hours', { start, end });
  if (start) return t('calendar-event-from', { start });
  if (end) return t('calendar-event-until', { end });
  return t('calendar-all-day');
}

/** When an event happens, said from `now`: its hours today, or its day and hours later on. */
export function whenFrom(event: CalendarEvent, now: Date): string {
  const hours = hoursOf(event, event.start);
  return sameDay(event.start, now) ? hours : t('calendar-event-day', { day: formatLongDate(local(event.start)), hours });
}
