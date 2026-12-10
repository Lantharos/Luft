import Gio from 'gi://Gio';
import type St from 'gi://St';
import {weatherSource} from 'resource:///com/lantharos/kestrel/kestrel.js';

import {named} from '../../lib/actors.js';
import {remember} from '../../lib/settings.js';
import {waitUntil} from '../../lib/wait.js';

export const settings = new Gio.Settings({schema_id: 'com.lantharos.kestrel.widgets'});
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export interface Placing {
  kind: string;
  size: 'small' | 'wide' | 'tall' | 'large' | 'extra-wide' | 'extra-large';
  column: number;
  row: number;
  material?: 'glass' | 'plain';
  options?: Record<string, unknown>;
}

export const DESK: Placing[] = [
  {kind: 'weather', size: 'small', column: 3, row: 0},
  {kind: 'digital-clock', size: 'wide', column: 4, row: 0},
  {kind: 'month-calendar', size: 'large', column: 3, row: 1},
  {kind: 'analog-clock', size: 'small', column: 5, row: 1, options: {seconds: false}},
  {kind: 'moon-phase', size: 'small', column: 5, row: 2},
  {kind: 'world-clocks', size: 'wide', column: 3, row: 3},
  {kind: 'sticky-note', size: 'small', column: 5, row: 3, options: {title: 'Prishtina', text: 'Train at 9:40, platform 2'}},
];

export const layer = () => named('kestrel-desktop-widgets');
export const shownWidgets = () => (layer()?.get_children() ?? []).filter(actor => (actor as St.Widget).has_style_class_name?.('kestrel-widget')) as St.Widget[];

export function sampleWeather() {
  const now = Date.now();
  const hour = now - now % HOUR;
  const conditions = ['clear', 'clear', 'clouds', 'clouds', 'rain', 'rain', 'clouds', 'clear', 'clear', 'clear', 'clouds', 'clear'] as const;
  return {
    condition: 'clouds' as const, temperature: 3, precipitation: 0, wind: 9, daytime: true,
    sunrise: hour - 6 * HOUR, sunset: hour + 3 * HOUR, nextSunrise: hour + 18 * HOUR, season: 'winter' as const, time: now,
    hours: conditions.map((condition, index) => ({time: hour + index * HOUR, condition, temperature: 3 - Math.round(index / 3), daytime: index < 3})),
    days: (['clouds', 'rain', 'snow', 'clear', 'clouds', 'storm', 'clear'] as const).map((condition, index) =>
      ({time: hour - hour % DAY + index * DAY, condition, high: 5 - index % 3, low: -2 - index % 4})),
  };
}

export function sampleTraffic() {
  const wave = (index: number, scale: number) => Math.round(scale * (1.2 + Math.sin(index / 3)) * (1 + (index % 5) / 4));
  return {
    down: Array.from({length: 40}, (_, index) => wave(index, 480_000)),
    up: Array.from({length: 40}, (_, index) => wave(index + 7, 60_000)),
    today: 3_400_000_000,
  };
}

export function place(widgets: readonly Placing[]) {
  settings.set_string('placed', JSON.stringify(widgets.map((widget, index) => ({id: `check-${index}`, display: 'primary', material: 'glass', options: {}, ...widget}))));
}

export async function withWidgets(widgets: readonly Placing[], body: () => Promise<void>) {
  const restore = remember(settings, ['placed']);
  weatherSource().pin(sampleWeather());
  place(widgets);
  try {
    await waitUntil(() => shownWidgets().length === widgets.length && shownWidgets().every(widget => widget.mapped), 'the desktop shows the widgets');
    await body();
  } finally {
    restore();
    weatherSource().pin(undefined);
  }
}
