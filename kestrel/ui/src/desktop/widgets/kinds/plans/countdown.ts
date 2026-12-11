import Clutter from 'gi://Clutter';

import { calendarEvents } from '../../../../shared/calendar/events.js';
import { t } from '../../../../shared/i18n/index.js';
import { Fit } from '../../core/fit.js';
import { daysBetween, formatter, lengthOf } from '../../core/format.js';
import { follow } from '../../core/live.js';
import { column, label, row, setText, spacer, wrapped } from '../../core/text.js';
import { everyMinute } from '../../core/ticker.js';
import type { WidgetKind } from '../../core/types.js';
import { calendarNews } from './feed.js';

const LOOKED_AT = 200;

export interface Target { title: string; date: number; eventId?: string; }

function followed(target: Target): Target {
  if (!target.eventId) return target;
  const event = calendarEvents().upcoming(new Date(), LOOKED_AT).find(candidate => candidate.id === target.eventId);
  return event ? { title: event.title, date: event.start.getTime(), eventId: event.id } : target;
}

function breakdown() {
  const units = [
    ['weeks', 'widgets-countdown-part-weeks'],
    ['days', 'widgets-countdown-part-days'],
    ['hours', 'widgets-countdown-part-hours'],
  ] as const;
  const parts = units.map(([unit, caption]) => {
    const count = label('kestrel-widget-level');
    const name = label('kestrel-widget-caption');
    return { unit, caption, count, name, actor: column('kestrel-widget-countdown-part', [count, name], { x_expand: true }) };
  });
  const actor = row('kestrel-widget-countdown-parts', parts.map(part => part.actor));
  const show = (left: number) => {
    const hours = Math.floor(left / 3_600_000);
    const counts = { weeks: Math.floor(hours / (24 * 7)), days: Math.floor(hours / 24) % 7, hours: hours % 24 };
    for (const { unit, caption, count, name } of parts) {
      setText(count, counts[unit].toLocaleString());
      setText(name, t(caption, { count: counts[unit] }));
    }
    actor.visible = hours >= 24;
  };
  return { actor, show };
}

export const countdown: WidgetKind = {
  id: 'countdown',
  name: () => t('widgets-countdown'),
  category: () => t('widgets-category-calendar'),
  sizes: ['small', 'wide', 'large'],
  lockScreen: false,
  ground: 'tile',
  defaults: { target: null },
  options: () => [{ type: 'text', key: 'title', label: t('widgets-countdown-what'), placeholder: t('widgets-countdown-placeholder') },
    { type: 'moment', key: 'target', label: t('widgets-countdown-when') }],
  create: ({ size, options, pace }) => {
    const stored = options.target as Target | null;
    if (!stored) return column('kestrel-widget-body', [spacer(), wrapped('kestrel-widget-caption', t('widgets-countdown-pick')), spacer()]);
    const small = size === 'small';
    const what = label(small ? 'kestrel-widget-caption' : 'kestrel-widget-title');
    const when = label('kestrel-widget-caption', { visible: !small });
    const count = label('kestrel-widget-huge');
    const unit = label('kestrel-widget-caption', { x_align: size === 'wide' ? Clutter.ActorAlign.END : Clutter.ActorAlign.START });
    const parts = breakdown();
    parts.actor.visible = size === 'large';
    const figure = column('kestrel-widget-countdown-figure', [new Fit(count, size === 'wide' ? Clutter.ActorAlign.END : Clutter.ActorAlign.START), unit],
      { x_expand: true, y_align: Clutter.ActorAlign.END });
    const body = size === 'wide'
      ? row('kestrel-widget-body', [column('kestrel-widget-countdown-what', [what, when, spacer()]), figure])
      : column('kestrel-widget-body', [what, when, spacer(), figure, parts.actor], { y_align: Clutter.ActorAlign.FILL });
    follow(body, pace, [everyMinute, calendarNews], () => {
      const target = followed({ ...stored, title: (options.title as string | undefined) || stored.title });
      const now = new Date();
      const date = new Date(target.date);
      const days = daysBetween(now, date);
      const left = date.getTime() - now.getTime();
      setText(what, target.title || formatter({ day: 'numeric', month: 'long' }).format(date));
      setText(when, formatter({ weekday: 'long', day: 'numeric', month: 'long' }).format(date));
      if (days > 0) {
        setText(count, days.toLocaleString());
        setText(unit, t('widgets-countdown-days', { days }));
      } else {
        setText(count, left > 0 ? lengthOf(left) : t('widgets-countdown-today'));
        setText(unit, '');
      }
      if (size === 'large') parts.show(Math.max(0, left));
    });
    return body;
  },
};
