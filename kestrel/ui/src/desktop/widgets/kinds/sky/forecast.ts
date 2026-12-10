import Clutter from 'gi://Clutter';
import St from 'gi://St';

import type { WeatherReport } from '../../../../extensions/api/v1/types.js';
import { t } from '../../../../shared/i18n/index.js';
import { formatter, hourOf } from '../../core/format.js';
import { scaleFactor } from '../../core/sizes.js';
import { column, label, row, setText } from '../../core/text.js';
import { degrees, weatherIcon } from './feed.js';

const BAR_LEAST = 6;

/** The coming hours side by side, every `step` hours. */
export function hourRow(count: number, step: number) {
  const actor = row('kestrel-widget-hours', [], { x_expand: true, y_align: Clutter.ActorAlign.CENTER });
  const cells = Array.from({ length: count }, () => {
    const at = label('kestrel-widget-hour-at', { x_align: Clutter.ActorAlign.CENTER });
    const icon = new St.Icon({ style_class: 'kestrel-widget-hour-icon', x_align: Clutter.ActorAlign.CENTER });
    const temperature = label('kestrel-widget-hour-temperature', { x_align: Clutter.ActorAlign.CENTER });
    actor.add_child(column('kestrel-widget-hour', [at, icon, temperature], { x_expand: true }));
    return { at, icon, temperature };
  });
  const show = (report: WeatherReport | null) => {
    const coming = report?.hours.filter((_hour, index) => index % step === 0).slice(0, count) ?? [];
    actor.visible = coming.length > 0;
    coming.forEach((hour, index) => {
      setText(cells[index].at, index === 0 ? t('widgets-now') : hourOf(new Date(hour.time)));
      cells[index].icon.icon_name = weatherIcon(hour.condition, hour.daytime);
      setText(cells[index].temperature, degrees(hour.temperature));
    });
  };
  return { actor, show };
}

/** The days ahead, one under the other, with a bar from each day's low to its high on the week's scale when `span` is wide enough to show it. */
export function dayList(count: number, span: number) {
  const actor = column(`kestrel-widget-days${span ? '' : ' kestrel-widget-days-narrow'}`, [], { x_expand: true });
  const rows = Array.from({ length: count }, () => {
    const name = label('kestrel-widget-day-name', { x_expand: !span });
    const icon = new St.Icon({ style_class: 'kestrel-widget-day-icon', y_align: Clutter.ActorAlign.CENTER });
    const low = label('kestrel-widget-day-low', { x_align: Clutter.ActorAlign.END });
    const high = label('kestrel-widget-day-high', { x_align: Clutter.ActorAlign.END });
    const track = new St.Widget({ style_class: 'kestrel-widget-day-track', layout_manager: new Clutter.FixedLayout(), width: span, visible: !!span,
      y_align: Clutter.ActorAlign.CENTER, x_expand: true });
    const bar = new St.Widget({ style_class: 'kestrel-widget-day-bar' });
    track.add_child(bar);
    const line = row('kestrel-widget-day', [name, icon, low, track, high]);
    actor.add_child(line);
    return { line, name, icon, low, high, bar };
  });
  const show = (report: WeatherReport | null) => {
    const days = report?.days.slice(0, count) ?? [];
    actor.visible = days.length > 0;
    const coldest = Math.min(...days.map(day => day.low));
    const range = Math.max(1, Math.max(...days.map(day => day.high)) - coldest);
    rows.forEach(({ line, name, icon, low, high, bar }, index) => {
      const day = days[index];
      line.visible = !!day;
      if (!day) return;
      setText(name, index === 0 ? t('widgets-today') : formatter({ weekday: 'short' }).format(new Date(day.time)));
      icon.icon_name = weatherIcon(day.condition, true);
      setText(low, degrees(day.low));
      setText(high, degrees(day.high));
      bar.set_position(Math.round((day.low - coldest) / range * span), 0);
      bar.width = Math.max(Math.round(BAR_LEAST * scaleFactor()), Math.round((day.high - day.low) / range * span));
    });
  };
  return { actor, show };
}
