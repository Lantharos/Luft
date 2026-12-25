import type { OwnEvent } from '@luft/extension-api';

import { addDays, dayOf, instantOf } from '../model/days.js';
import { following } from '../model/repeats.js';
import type { Reminder } from '../model/types.js';

export const CALENDAR_COLOR = '#f5a524';
const DAYS_AHEAD = 366;
const MOST_REPEATS = 400;

function event({ id, title, when }: Reminder, day: string): OwnEvent {
  if (!when!.time) return { id: `${id}/${day}`, title, start: instantOf(day, '00:00'), end: instantOf(addDays(day, 1), '00:00'), allDay: true };
  const at = instantOf(day, when!.time);
  return { id: `${id}/${day}`, title, start: at, end: at };
}

/** Open reminders and birthdays with a date, as calendar events, each repeat up to a year ahead its own event. */
export function calendarEvents(reminders: readonly Reminder[], now: number): OwnEvent[] {
  const last = addDays(dayOf(now), DAYS_AHEAD);
  return reminders.filter(reminder => reminder.when && reminder.kind !== 'goal' && reminder.doneAt === null).flatMap(reminder => {
    const days = [reminder.when!.day];
    while (reminder.repeat && days.length < MOST_REPEATS) {
      const next = following(reminder.repeat, days.at(-1)!);
      if (!next || next > last) break;
      days.push(next);
    }
    return days.map(day => event(reminder, day));
  });
}
