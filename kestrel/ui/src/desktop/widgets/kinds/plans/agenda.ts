import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import St from 'gi://St';

import { calendarEvents, type CalendarEvent } from '../../../../shared/calendar/events.js';
import { t } from '../../../../shared/i18n/index.js';
import { dayOf, daysBetween, timeOf } from '../../core/format.js';
import { column, keyedRows, label, row } from '../../core/text.js';
import { chosen } from './feed.js';

const LOOKED_AT = 40;
const JOIN_BEFORE_MS = 15 * 60_000;

export interface AgendaLook {
  /** Puts a heading over each day's events. */
  days?: boolean;
  /** Adds where an event is to its time. */
  places?: boolean;
}

function when(event: CalendarEvent, now: Date, days: boolean): string {
  if (event.allDay) return days ? t('widgets-all-day') : dayOf(event.start, now);
  const range = `${timeOf(event.start)} – ${timeOf(event.end)}`;
  return days || daysBetween(now, event.start) === 0 ? range : `${dayOf(event.start, now)}, ${timeOf(event.start)}`;
}

function eventRow(event: CalendarEvent, now: Date, preview: boolean, look: AgendaLook): Clutter.Actor {
  const bar = new St.Widget({ style_class: 'kestrel-widget-event-bar', style: event.color ? `background-color: ${event.color};` : '' });
  const time = when(event, now, !!look.days);
  const caption = look.places && event.location ? t('widgets-event-where', { time, place: event.location }) : time;
  const texts = column('kestrel-widget-event-texts', [label('kestrel-widget-event-title', { text: event.title }), label('kestrel-widget-caption', { text: caption })],
    { x_expand: true, y_align: Clutter.ActorAlign.CENTER });
  const children: Clutter.Actor[] = [bar, texts];
  const startsSoon = event.start.getTime() - now.getTime() < JOIN_BEFORE_MS && event.end > now;
  if (event.joinUrl && startsSoon) {
    const join = new St.Button({ style_class: 'kestrel-widget-pill', label: t('widgets-up-next-join'), can_focus: !preview, reactive: !preview, y_align: Clutter.ActorAlign.CENTER });
    join.connect('clicked', () => Gio.AppInfo.launch_default_for_uri(event.joinUrl!, null));
    children.push(join);
  }
  return row('kestrel-widget-event', children);
}

type Item = { event: CalendarEvent } | { day: Date };

/** The next events of the calendars picked in `calendars`, as many as `count`, with a line when there are none. */
export function agenda(calendars: unknown, count: number, preview: boolean, look: AgendaLook = {}) {
  const list = column('kestrel-widget-events');
  const empty = label('kestrel-widget-caption', { text: t('widgets-up-next-nothing') });
  const actor = column('kestrel-widget-agenda', [list, empty], { x_expand: true });
  const included = chosen(calendars);
  let now = new Date();
  const show = keyedRows<Item>(list,
    items => `${now.getMinutes()}|${items.map(item => 'event' in item ? `${item.event.id}${item.event.start.getTime()}${item.event.title}` : item.day.getTime()).join()}`,
    item => 'event' in item ? eventRow(item.event, now, preview, look) : label('kestrel-widget-agenda-day', { text: dayOf(item.day, now) }));
  const update = () => {
    now = new Date();
    const events = calendarEvents().upcoming(now, LOOKED_AT).filter(included).slice(0, count);
    const items: Item[] = [];
    let lastDay = -Infinity;
    for (const event of events) {
      const day = Math.max(0, daysBetween(now, event.start));
      if (look.days && day !== lastDay) items.push({ day: new Date(now.getFullYear(), now.getMonth(), now.getDate() + day) });
      lastDay = day;
      items.push({ event });
    }
    show(items);
    empty.visible = !events.length;
  };
  return { actor, update };
}
