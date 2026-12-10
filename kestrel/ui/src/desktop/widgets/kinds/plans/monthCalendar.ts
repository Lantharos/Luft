import { calendarEvents } from '../../../../shared/calendar/events.js';
import { t } from '../../../../shared/i18n/index.js';
import { WeekStart } from '../../../../surfaces/notifications/calendar/weekStart.js';
import { DAY_MS, formatter, startOfDay } from '../../core/format.js';
import { follow, type Source } from '../../core/live.js';
import { column, label, row, setText, spacer } from '../../core/text.js';
import { everyMinute } from '../../core/ticker.js';
import type { WidgetKind } from '../../core/types.js';
import { agenda } from './agenda.js';
import { calendarNews, chosen } from './feed.js';
import { dayGrid, type Month, WEEKS } from './monthGrid.js';

const MONTH_SHARE = 0.9;
const AGENDA = { small: 0, wide: 1, tall: 4, large: 3, 'extra-large': 6 };
type Size = keyof typeof AGENDA;

const weekStarts: Source = changed => new WeekStart().watch(changed);

function monthOf(weekStart: number, included: ReturnType<typeof chosen>): Month {
  const today = startOfDay(new Date());
  const first = new Date(today.getFullYear(), today.getMonth(), 1);
  const lead = (first.getDay() - weekStart + 7) % 7;
  const start = new Date(first.getFullYear(), first.getMonth(), 1 - lead);
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + WEEKS * 7);
  const busy = new Set(calendarEvents().between(start, end).filter(included).flatMap(event => {
    const days: number[] = [];
    for (let day = startOfDay(event.start).getTime(); day < event.end.getTime(); day += DAY_MS) days.push(startOfDay(new Date(day)).getTime());
    return days.length ? days : [startOfDay(event.start).getTime()];
  }));
  return { today, start, busy };
}

export const monthCalendar: WidgetKind = {
  id: 'month-calendar',
  name: () => t('widgets-month-calendar'),
  category: () => t('widgets-category-calendar'),
  sizes: Object.keys(AGENDA) as Size[],
  lockScreen: false,
  ground: 'tile',
  defaults: { calendars: [] },
  options: () => [{ type: 'calendars', key: 'calendars', label: t('widgets-calendars') }],
  create: ({ size: given, height, options, pace, preview }) => {
    const size = given as Size;
    const wide = size === 'wide';
    const title = label('kestrel-widget-title', { x_expand: true });
    const date = label('kestrel-widget-caption', { visible: wide });
    const grid = dayGrid(`kestrel-widget-month-${size}`, wide ? 1 : WEEKS, size !== 'small', size === 'extra-large');
    const events = agenda(options.calendars, AGENDA[size], preview, { places: size === 'extra-large', days: size === 'extra-large' });
    events.actor.visible = size !== 'small';
    const month = column('kestrel-widget-month-sheet', [row('kestrel-widget-header', [title, date]), grid.actor], { x_expand: size !== 'extra-large', y_expand: size === 'extra-large' });
    if (size === 'extra-large') month.width = Math.round(height * MONTH_SHARE);
    const body = size === 'extra-large'
      ? row('kestrel-widget-body kestrel-widget-month-beside', [month, column('kestrel-widget-month-agenda', [label('kestrel-widget-title', { text: t('widgets-up-next') }), events.actor, spacer()], { x_expand: true })])
      : column('kestrel-widget-body kestrel-widget-month-body', [month, events.actor, spacer()]);
    const weekStart = new WeekStart();
    const included = chosen(options.calendars);
    let shown = '';
    follow(body, pace, [everyMinute, calendarNews, weekStarts], () => {
      events.update();
      const shownMonth = monthOf(weekStart.day, included);
      const key = `${shownMonth.today.getTime()}|${weekStart.day}|${[...shownMonth.busy].join()}`;
      if (key === shown) return;
      shown = key;
      setText(title, formatter({ month: 'long' }).format(shownMonth.today));
      setText(date, formatter({ weekday: 'long' }).format(shownMonth.today));
      grid.show(shownMonth);
    });
    return body;
  },
};
