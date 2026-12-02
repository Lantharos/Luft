import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { t } from '../../../../shared/i18n/index.js';
import { Fit } from '../../core/fit.js';
import { hourOf } from '../../core/format.js';
import { follow } from '../../core/live.js';
import { column, label, row, setText, spacer } from '../../core/text.js';
import type { WidgetKind } from '../../core/types.js';
import { conditionText, degrees, latestWeather, weatherIcon, weatherNews } from './feed.js';

const HOURS_SHOWN = 6;
const HOUR_STEP = 2;

export const weather: WidgetKind = {
  id: 'weather',
  name: () => t('widgets-weather'),
  category: () => t('widgets-category-weather'),
  sizes: ['small'],
  lockScreen: true,
  ground: 'tile',
  defaults: {},
  create: ({ pace }) => {
    const icon = new St.Icon({ style_class: 'kestrel-widget-weather-icon', x_align: Clutter.ActorAlign.START });
    const temperature = label('kestrel-widget-big');
    const caption = label('kestrel-widget-caption');
    const body = column('kestrel-widget-body', [icon, spacer(), new Fit(temperature), caption]);
    follow(body, pace, [weatherNews], () => {
      const report = latestWeather();
      icon.icon_name = report ? weatherIcon(report.condition, report.daytime) : 'weather-severe-alert-symbolic';
      icon.opacity = report ? 255 : 120;
      setText(temperature, report ? degrees(report.temperature) : '–');
      setText(caption, report ? conditionText(report.condition) : t('widgets-weather-unknown'));
    });
    return body;
  },
};

export const hourlyForecast: WidgetKind = {
  id: 'hourly-forecast',
  name: () => t('widgets-hourly-forecast'),
  category: () => t('widgets-category-weather'),
  sizes: ['wide'],
  lockScreen: true,
  ground: 'tile',
  defaults: {},
  create: ({ pace }) => {
    const now = label('kestrel-widget-title', { x_expand: true });
    const next = label('kestrel-widget-caption');
    const hours = row('kestrel-widget-hours', [], { x_expand: true });
    const body = column('kestrel-widget-body', [row('kestrel-widget-header', [now, next]), spacer(), hours]);
    const cells = Array.from({ length: HOURS_SHOWN }, () => {
      const at = label('kestrel-widget-hour-at', { x_align: Clutter.ActorAlign.CENTER });
      const icon = new St.Icon({ style_class: 'kestrel-widget-hour-icon', x_align: Clutter.ActorAlign.CENTER });
      const temperature = label('kestrel-widget-hour-temperature', { x_align: Clutter.ActorAlign.CENTER });
      hours.add_child(column('kestrel-widget-hour', [at, icon, temperature], { x_expand: true }));
      return { at, icon, temperature };
    });
    follow(body, pace, [weatherNews], () => {
      const report = latestWeather();
      const coming = report?.hours.filter((_hour, index) => index % HOUR_STEP === 0).slice(0, HOURS_SHOWN) ?? [];
      hours.visible = coming.length > 0;
      setText(now, report ? `${degrees(report.temperature)} ${conditionText(report.condition)}` : t('widgets-weather-unknown'));
      const change = report?.hours.find(hour => hour.condition !== report.condition);
      setText(next, change ? t('widgets-weather-from', { condition: conditionText(change.condition), time: hourOf(new Date(change.time)) }) : '');
      coming.forEach((hour, index) => {
        setText(cells[index].at, index === 0 ? t('widgets-now') : hourOf(new Date(hour.time)));
        cells[index].icon.icon_name = weatherIcon(hour.condition, hour.daytime);
        setText(cells[index].temperature, degrees(hour.temperature));
      });
    });
    return body;
  },
};
