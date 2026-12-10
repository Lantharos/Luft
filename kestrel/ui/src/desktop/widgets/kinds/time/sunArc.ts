import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { t } from '../../../../shared/i18n/index.js';
import { lengthOf, timeOf } from '../../core/format.js';
import { follow } from '../../core/live.js';
import { column, label, row, setText, spacer } from '../../core/text.js';
import { everyMinute } from '../../core/ticker.js';
import type { WidgetKind } from '../../core/types.js';
import { latestWeather, weatherNews } from '../sky/feed.js';

const HORIZON = 0.8;
const ARC_SHARE = 0.42;
const LARGE_ARC_SHARE = 0.5;

interface Sky { sunrise: number; sunset: number; nextSunrise: number; now: number; }

function sunAt({ sunrise, sunset, nextSunrise, now }: Sky): { along: number; up: boolean } {
  if (now >= sunrise && now <= sunset) return { along: (now - sunrise) / (sunset - sunrise), up: true };
  const morning = now < sunrise ? sunrise : nextSunrise;
  const evening = now < sunrise ? sunset - (nextSunrise - sunrise) : sunset;
  return { along: (now - evening) / (morning - evening), up: false };
}

function paint(area: St.DrawingArea, sky: () => Sky | null): void {
  area.connect('repaint', () => {
    const cr = area.get_context();
    const [width, height] = area.get_surface_size();
    const { red, green, blue } = area.get_theme_node().get_foreground_color();
    const ink = (alpha: number) => cr.setSourceRGBA(red / 255, green / 255, blue / 255, alpha);
    const scale = height / 86;
    const horizon = height * HORIZON;
    const inset = 8 * scale;
    const top = -height * 0.1;
    cr.setLineCap(1);
    cr.setLineWidth(2 * scale);
    ink(0.35);
    cr.setDash([3 * scale, 6 * scale], 0);
    cr.moveTo(inset, horizon);
    cr.curveTo(width * 0.28, top, width * 0.72, top, width - inset, horizon);
    cr.stroke();
    cr.setDash([], 0);
    ink(0.2);
    cr.setLineWidth(1.5 * scale);
    cr.moveTo(0, horizon);
    cr.lineTo(width, horizon);
    cr.stroke();
    const shown = sky();
    if (shown) {
      const { along, up } = sunAt(shown);
      const u = Math.min(1, Math.max(0, along));
      const bezier = (a: number, b: number, c: number, d: number) => (1 - u) ** 3 * a + 3 * (1 - u) ** 2 * u * b + 3 * (1 - u) * u ** 2 * c + u ** 3 * d;
      const x = up ? bezier(inset, width * 0.28, width * 0.72, width - inset) : inset + u * (width - 2 * inset);
      const y = up ? bezier(horizon, top, top, horizon) : horizon + 10 * scale;
      if (up) cr.setSourceRGBA(0.91, 0.64, 0.42, 1);
      else ink(0.75);
      cr.arc(x, y, 6 * scale, 0, 2 * Math.PI);
      cr.fill();
    }
    cr.$dispose();
  });
}

export const sunArc: WidgetKind = {
  id: 'sun-arc',
  name: () => t('widgets-sun-arc'),
  category: () => t('widgets-category-time'),
  sizes: ['small', 'wide', 'large'],
  lockScreen: true,
  ground: 'tile',
  defaults: {},
  create: ({ size, pace, height }) => {
    let sky: Sky | null = null;
    const small = size === 'small';
    const arc = new St.DrawingArea({ style_class: 'kestrel-widget-arc', x_expand: true, height: Math.round(height * (size === 'large' ? LARGE_ARC_SHARE : ARC_SHARE)) });
    paint(arc, () => sky);
    const rise = label('kestrel-widget-caption');
    const middle = label(size === 'large' ? 'kestrel-widget-title' : 'kestrel-widget-sun-wait', { x_align: small ? Clutter.ActorAlign.START : Clutter.ActorAlign.CENTER });
    const set = label('kestrel-widget-caption');
    const daylight = label('kestrel-widget-caption', { x_align: Clutter.ActorAlign.CENTER, visible: size === 'large' });
    const times = small ? column('kestrel-widget-sun-times', [rise, set]) : row('kestrel-widget-sun-times', [rise, spacer(), set]);
    const body = column('kestrel-widget-body', [arc, middle, spacer(), daylight, times]);
    follow(body, pace, [everyMinute, weatherNews], () => {
      const report = latestWeather();
      const now = Date.now();
      sky = report && { sunrise: report.sunrise, sunset: report.sunset, nextSunrise: report.nextSunrise, now };
      arc.queue_repaint();
      if (!report) {
        for (const text of [rise, set, daylight]) setText(text, '');
        setText(middle, t('widgets-sun-arc-unknown'));
        return;
      }
      const tomorrow = now > report.sunset;
      const dark = now < report.sunrise || tomorrow;
      setText(rise, t('widgets-sunrise', { time: timeOf(new Date(tomorrow ? report.nextSunrise : report.sunrise)) }));
      setText(set, t('widgets-sunset', { time: timeOf(new Date(report.sunset)) }));
      rise.visible = !small || dark;
      set.visible = !small || !dark;
      setText(daylight, t('widgets-sun-arc-daylight', { length: lengthOf(report.sunset - report.sunrise) }));
      setText(middle, dark
        ? t('widgets-sun-arc-light-in', { length: lengthOf((tomorrow ? report.nextSunrise : report.sunrise) - now) })
        : t('widgets-sun-arc-dark-in', { length: lengthOf(report.sunset - now) }));
    });
    return body;
  },
};
