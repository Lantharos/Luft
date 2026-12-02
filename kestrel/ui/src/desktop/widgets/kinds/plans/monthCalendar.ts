import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { calendarEvents } from '../../../../shared/calendar/events.js';
import { t } from '../../../../shared/i18n/index.js';
import { WeekStart } from '../../../../surfaces/notifications/calendar/weekStart.js';
import { DAY_MS, formatter, startOfDay } from '../../core/format.js';
import { follow, type Source } from '../../core/live.js';
import { column, label, setText } from '../../core/text.js';
import { everyMinute } from '../../core/ticker.js';
import type { WidgetKind } from '../../core/types.js';
import { calendarNews, chosen } from './feed.js';

const WEEKS = 6;

const weekStarts: Source = changed => new WeekStart().watch(changed);

export const monthCalendar: WidgetKind = {
  id: 'month-calendar',
  name: () => t('widgets-month-calendar'),
  category: () => t('widgets-category-calendar'),
  sizes: ['small', 'large'],
  lockScreen: false,
  ground: 'tile',
  defaults: { calendars: [] },
  options: () => [{ type: 'calendars', key: 'calendars', label: t('widgets-calendars') }],
  create: ({ size, options, pace }) => {
    const large = size === 'large';
    const title = label('kestrel-widget-title');
    const layout = new Clutter.GridLayout({ column_homogeneous: true, row_homogeneous: true });
    const grid = new St.Widget({ style_class: `kestrel-widget-month kestrel-widget-month-${size}`, layout_manager: layout, x_expand: true, y_expand: large });
    const heads = Array.from({ length: 7 }, (_, column) => {
      const head = label('kestrel-widget-month-head', { x_align: Clutter.ActorAlign.CENTER, visible: large });
      layout.attach(head, column, 0, 1, 1);
      return head;
    });
    const cells = Array.from({ length: WEEKS * 7 }, (_, index) => {
      const day = label('kestrel-widget-month-day', { x_align: Clutter.ActorAlign.CENTER });
      const dot = new St.Widget({ style_class: 'kestrel-widget-month-dot', x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.END, opacity: 0 });
      const cell = new St.Widget({ layout_manager: new Clutter.BinLayout(), x_align: Clutter.ActorAlign.CENTER });
      cell.add_child(day);
      cell.add_child(dot);
      layout.attach(cell, index % 7, Math.floor(index / 7) + 1, 1, 1);
      return { cell, day, dot };
    });
    const weekStart = new WeekStart();
    const included = chosen(options.calendars);
    let shown = '';
    const body = column('kestrel-widget-body kestrel-widget-month-body', [title, grid]);
    follow(body, pace, [everyMinute, calendarNews, weekStarts], () => {
      const today = startOfDay(new Date());
      const first = new Date(today.getFullYear(), today.getMonth(), 1);
      const lead = (first.getDay() - weekStart.day + 7) % 7;
      const start = new Date(first.getFullYear(), first.getMonth(), 1 - lead);
      const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + WEEKS * 7);
      const busy = new Set(calendarEvents().between(start, end).filter(included)
        .flatMap(event => {
          const days: number[] = [];
          for (let day = startOfDay(event.start).getTime(); day < event.end.getTime(); day += DAY_MS) days.push(startOfDay(new Date(day)).getTime());
          return days.length ? days : [startOfDay(event.start).getTime()];
        }));
      const key = `${today.getTime()}|${weekStart.day}|${[...busy].join()}`;
      if (key === shown) return;
      shown = key;
      setText(title, formatter({ month: 'long' }).format(today));
      heads.forEach((head, index) => setText(head, formatter({ weekday: 'narrow' }).format(new Date(start.getFullYear(), start.getMonth(), start.getDate() + index))));
      const days = Math.round((new Date(today.getFullYear(), today.getMonth() + 1, 1).getTime() - first.getTime()) / DAY_MS);
      const rows = Math.ceil((lead + days) / 7);
      cells.forEach(({ cell, day, dot }, index) => {
        const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + index);
        const inMonth = date.getMonth() === today.getMonth();
        cell.visible = Math.floor(index / 7) < rows;
        setText(day, inMonth ? `${date.getDate()}` : '');
        const isToday = date.getTime() === today.getTime();
        day.style_class = `kestrel-widget-month-day${isToday ? ' today' : ''}`;
        dot.style_class = `kestrel-widget-month-dot${isToday ? ' today' : ''}`;
        dot.opacity = inMonth && busy.has(date.getTime()) ? 255 : 0;
      });
    });
    return body;
  },
};
