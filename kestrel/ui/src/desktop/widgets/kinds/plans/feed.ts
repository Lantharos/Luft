import { calendarEvents, type CalendarEvent } from '../../../../shared/calendar/events.js';
import type { Source } from '../../core/live.js';

export const calendarNews: Source = changed => {
  const store = calendarEvents();
  const id = store.connect('changed', () => changed());
  return () => store.disconnect(id);
};

export function chosen(calendars: unknown): (event: CalendarEvent) => boolean {
  const ids = calendars as string[];
  return event => !ids.length || ids.includes(event.calendarId);
}
