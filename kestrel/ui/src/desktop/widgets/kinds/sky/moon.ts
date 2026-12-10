import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { t } from '../../../../shared/i18n/index.js';
import { DAY_MS } from '../../core/format.js';
import { follow } from '../../core/live.js';
import { column, label, row, setText, spacer } from '../../core/text.js';
import { every } from '../../core/ticker.js';
import type { WidgetKind } from '../../core/types.js';

const SYNODIC_DAYS = 29.530588853;
const KNOWN_NEW_MOON = Date.UTC(2000, 0, 6, 18, 14);
const PHASES = [
  'widgets-moon-new',
  'widgets-moon-waxing-crescent',
  'widgets-moon-first-quarter',
  'widgets-moon-waxing-gibbous',
  'widgets-moon-full',
  'widgets-moon-waning-gibbous',
  'widgets-moon-last-quarter',
  'widgets-moon-waning-crescent',
];

export function moonAge(now: number): number {
  const days = (now - KNOWN_NEW_MOON) / DAY_MS;
  return ((days % SYNODIC_DAYS) + SYNODIC_DAYS) % SYNODIC_DAYS;
}

function phaseOf(age: number): string {
  return PHASES[Math.floor((age / SYNODIC_DAYS) * 8 + 0.5) % 8];
}

function paint(area: St.DrawingArea, age: () => number): void {
  area.connect('repaint', () => {
    const cr = area.get_context();
    const [width, height] = area.get_surface_size();
    const { red, green, blue } = area.get_theme_node().get_foreground_color();
    const radius = Math.min(width, height) / 2 - 1;
    const fraction = age() / SYNODIC_DAYS;
    const lit = (1 - Math.cos(fraction * 2 * Math.PI)) / 2;
    cr.translate(width / 2, height / 2);
    cr.setSourceRGBA(red / 255, green / 255, blue / 255, 0.18);
    cr.arc(0, 0, radius, 0, 2 * Math.PI);
    cr.fill();
    cr.setSourceRGBA(red / 255, green / 255, blue / 255, 0.95);
    const terminator = 1 - 2 * lit;
    if (fraction >= 0.5) cr.scale(-1, 1);
    cr.arc(0, 0, radius, -Math.PI / 2, Math.PI / 2);
    cr.save();
    cr.scale(terminator || 1e-4, 1);
    cr.arcNegative(0, 0, radius, Math.PI / 2, -Math.PI / 2);
    cr.restore();
    cr.closePath();
    cr.fill();
    cr.$dispose();
  });
}

export const moonPhase: WidgetKind = {
  id: 'moon-phase',
  name: () => t('widgets-moon-phase'),
  category: () => t('widgets-category-weather'),
  sizes: ['small', 'wide'],
  lockScreen: true,
  ground: 'tile',
  defaults: {},
  create: ({ size, pace, width, height }) => {
    const wide = size === 'wide';
    let age = moonAge(Date.now());
    const diameter = Math.round(wide ? height * 0.62 : width * 0.36);
    const moon = new St.DrawingArea({ style_class: 'kestrel-widget-moon', width: diameter, height: diameter, x_align: Clutter.ActorAlign.START,
      y_align: wide ? Clutter.ActorAlign.CENTER : Clutter.ActorAlign.FILL });
    paint(moon, () => age);
    const phase = label('kestrel-widget-title');
    const lit = label('kestrel-widget-caption', { visible: wide });
    const full = label('kestrel-widget-caption');
    const fresh = label('kestrel-widget-caption', { visible: wide });
    const body = wide
      ? row('kestrel-widget-body kestrel-widget-moon-beside', [moon, column('kestrel-widget-moon-texts', [phase, lit, spacer(), full, fresh], { x_expand: true })])
      : column('kestrel-widget-body', [moon, spacer(), phase, full]);
    follow(body, pace, [every(3600)], () => {
      age = moonAge(Date.now());
      moon.queue_repaint();
      setText(phase, t(phaseOf(age)));
      const toFull = Math.round(((SYNODIC_DAYS / 2 - age) % SYNODIC_DAYS + SYNODIC_DAYS) % SYNODIC_DAYS);
      const toNew = Math.round(SYNODIC_DAYS - age);
      setText(lit, t('widgets-moon-lit', { percent: Math.round((1 - Math.cos(age / SYNODIC_DAYS * 2 * Math.PI)) / 2 * 100) }));
      if (wide) {
        setText(full, t('widgets-moon-full-in', { days: toFull }));
        setText(fresh, t('widgets-moon-new-in', { days: toNew }));
        return;
      }
      setText(full, toFull <= toNew ? t('widgets-moon-full-in', { days: toFull }) : t('widgets-moon-new-in', { days: toNew }));
    });
    return body;
  },
};
