import { type CalendarEvent as StoredEvent, calendarEvents } from '../../../../shared/calendar/events.js';
import type { ApiContext } from '../core/context.js';
import type { Calendar, CalendarEvent, OwnCalendar, OwnEvent, ProvidedCalendar } from '../types.js';

const plain = ({ id, calendarId, title, start, end, allDay, color, location, joinUrl }: StoredEvent): CalendarEvent =>
  ({ id, calendarId, title, start: start.getTime(), end: end.getTime(), allDay, color, location, joinUrl });

export function calendarApi({ manifest, scope }: ApiContext): Calendar {
  const store = calendarEvents();
  let provided = 0;
  return {
    calendars: () => Promise.resolve(store.calendars()),
    events: (start, end) => Promise.resolve(store.between(new Date(start), new Date(end)).map(plain)),
    onChanged: changed => {
      const id = store.connect('changed', scope.guard(changed));
      return scope.disposable(() => store.disconnect(id));
    },
    provide: (own: OwnCalendar): ProvidedCalendar => {
      const calendarId = `${manifest.id}/${provided++}`;
      let { title, color, events: owned } = own;
      const shown = () => owned.map(({ id, title: name, start, end, allDay = false, location, joinUrl }: OwnEvent): StoredEvent =>
        ({ id: `${calendarId}/${id}`, calendarId, title: name, start: new Date(start), end: new Date(end), allDay, color, location, joinUrl }));
      let events = shown();
      const withdraw = store.provide({
        get info() {
          return { id: calendarId, title, color, writable: false };
        },
        get events() {
          return events;
        },
      });
      const handle = scope.disposable(withdraw);
      return {
        update: changes => {
          ({ title = title, color = color, events: owned = owned } = changes);
          events = shown();
          store.refresh();
        },
        dispose: () => handle.dispose(),
      };
    },
  };
}
