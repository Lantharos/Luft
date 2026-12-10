import Clutter from 'gi://Clutter';
import St from 'gi://St';

import type { WeatherReport } from '../../../../extensions/api/v1/types.js';
import { t } from '../../../../shared/i18n/index.js';
import { Fit } from '../../core/fit.js';
import { hourOf } from '../../core/format.js';
import { follow } from '../../core/live.js';
import { column, label, row, setText, spacer } from '../../core/text.js';
import type { WidgetKind } from '../../core/types.js';
import { conditionText, degrees, latestWeather, weatherIcon, weatherNews } from './feed.js';
import { dayList, hourRow } from './forecast.js';

const DAY_BAR = 0.28;

function now(iconStyle: string, temperatureStyle: string) {
  const icon = new St.Icon({ style_class: iconStyle, x_align: Clutter.ActorAlign.START });
  const temperature = label(temperatureStyle);
  const caption = label('kestrel-widget-caption');
  const range = label('kestrel-widget-caption');
  const show = (report: WeatherReport | null) => {
    icon.icon_name = report ? weatherIcon(report.condition, report.daytime) : 'weather-severe-alert-symbolic';
    icon.opacity = report ? 255 : 120;
    setText(temperature, report ? degrees(report.temperature) : '–');
    setText(caption, report ? conditionText(report.condition) : t('widgets-weather-unknown'));
    const today = report?.days[0];
    range.visible = !!today;
    if (today) setText(range, t('widgets-weather-high-low', { high: degrees(today.high), low: degrees(today.low) }));
  };
  return { icon, temperature: new Fit(temperature), caption, range, show };
}

function headline() {
  const now = label('kestrel-widget-title', { x_expand: true });
  const next = label('kestrel-widget-caption');
  const show = (report: WeatherReport | null) => {
    setText(now, report ? `${degrees(report.temperature)} ${conditionText(report.condition)}` : t('widgets-weather-unknown'));
    const change = report?.hours.find(hour => hour.condition !== report.condition);
    setText(next, change ? t('widgets-weather-from', { condition: conditionText(change.condition), time: hourOf(new Date(change.time)) }) : '');
  };
  return { actor: row('kestrel-widget-header', [now, next]), show };
}

export const weather: WidgetKind = {
  id: 'weather',
  name: () => t('widgets-weather'),
  category: () => t('widgets-category-weather'),
  sizes: ['small', 'wide', 'tall', 'large', 'extra-wide'],
  lockScreen: true,
  ground: 'tile',
  defaults: {},
  create: ({ size, width, pace }) => {
    const parts: { show(report: WeatherReport | null): void }[] = [];
    const use = <Part extends { show(report: WeatherReport | null): void }>(part: Part) => (parts.push(part), part);
    let body: St.BoxLayout;
    if (size === 'small') {
      const current = use(now('kestrel-widget-weather-icon', 'kestrel-widget-big'));
      body = column('kestrel-widget-body', [current.icon, spacer(), current.temperature, current.caption]);
    } else if (size === 'wide') {
      body = column('kestrel-widget-body', [use(headline()).actor, spacer(), use(hourRow(6, 2)).actor]);
    } else if (size === 'extra-wide') {
      const current = use(now('kestrel-widget-weather-icon', 'kestrel-widget-big'));
      body = row('kestrel-widget-body kestrel-widget-weather-across', [
        column('kestrel-widget-weather-now', [current.icon, spacer(), current.temperature, current.caption]), use(hourRow(12, 1)).actor]);
    } else if (size === 'tall') {
      const current = use(now('kestrel-widget-weather-icon', 'kestrel-widget-big'));
      body = column('kestrel-widget-body', [row('kestrel-widget-header', [current.icon, spacer(), current.temperature]), current.caption, current.range, spacer(),
        use(dayList(5, 0)).actor]);
    } else {
      const current = use(now('kestrel-widget-weather-icon', 'kestrel-widget-big'));
      body = column('kestrel-widget-body kestrel-widget-weather-large', [
        row('kestrel-widget-header', [column('kestrel-widget-weather-now', [current.temperature, current.caption], { x_expand: true }), current.icon]),
        use(hourRow(6, 2)).actor, spacer(), use(dayList(4, Math.round(width * DAY_BAR))).actor]);
    }
    follow(body, pace, [weatherNews], () => {
      const report = latestWeather();
      for (const part of parts) part.show(report);
    });
    return body;
  },
};
