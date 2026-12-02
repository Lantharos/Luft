import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import St from 'gi://St';

import { calendarEvents, type CalendarEvent } from '../../../../shared/calendar/events.js';
import { t } from '../../../../shared/i18n/index.js';
import { dayOf, daysBetween, timeOf } from '../../core/format.js';
import { follow } from '../../core/live.js';
import { column, keyedRows, label, row, setText, spacer } from '../../core/text.js';
import { everyMinute } from '../../core/ticker.js';
import type { WidgetKind, WidgetSize } from '../../core/types.js';
import { calendarNews, chosen } from './feed.js';

const SHOWN: Record<WidgetSize, number> = { small: 1, wide: 2, large: 5, tall: 5 };
const LOOKED_AT = 40;
const JOIN_BEFORE_MS = 15 * 60_000;

function when(event: CalendarEvent, now: Date): string {
  if (event.allDay) return dayOf(event.start, now);
  const range = `${timeOf(event.start)} – ${timeOf(event.end)}`;
  return daysBetween(now, event.start) === 0 ? range : `${dayOf(event.start, now)}, ${timeOf(event.start)}`;
}

function eventRow(event: CalendarEvent, now: Date, preview: boolean): Clutter.Actor {
  const bar = new St.Widget({ style_class: 'kestrel-widget-event-bar', style: event.color ? `background-color: ${event.color};` : '' });
  const texts = column('kestrel-widget-event-texts', [label('kestrel-widget-event-title', { text: event.title }), label('kestrel-widget-caption', { text: when(event, now) })],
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

export const upNext: WidgetKind = {
  id: 'up-next',
  name: () => t('widgets-up-next'),
  category: () => t('widgets-category-calendar'),
  sizes: ['wide', 'large'],
  lockScreen: false,
  ground: 'tile',
  defaults: { calendars: [] },
  options: () => [{ type: 'calendars', key: 'calendars', label: t('widgets-calendars') }],
  create: ({ size, options, pace, preview }) => {
    const title = label('kestrel-widget-title', { text: t('widgets-up-next') });
    const list = column('kestrel-widget-events');
    const empty = label('kestrel-widget-caption', { text: t('widgets-up-next-nothing') });
    const body = column('kestrel-widget-body', [title, list, empty, spacer()]);
    const included = chosen(options.calendars);
    let now = new Date();
    const show = keyedRows<CalendarEvent>(list, events => `${now.getMinutes()}|${events.map(event => `${event.id}${event.start.getTime()}${event.title}`).join()}`,
      event => eventRow(event, now, preview));
    follow(body, pace, [everyMinute, calendarNews], () => {
      now = new Date();
      const events = calendarEvents().upcoming(now, LOOKED_AT).filter(included).slice(0, SHOWN[size]);
      show(events);
      empty.visible = !events.length;
      setText(title, t('widgets-up-next'));
    });
    return body;
  },
};
