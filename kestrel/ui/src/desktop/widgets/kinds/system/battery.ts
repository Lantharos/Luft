import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { battery, type BatteryState } from '../../../../shared/battery/battery.js';
import { t } from '../../../../shared/i18n/index.js';
import { lengthOf } from '../../core/format.js';
import { Fit } from '../../core/fit.js';
import { follow, type Source } from '../../core/live.js';
import { Ring } from '../../core/ring.js';
import { column, label, row, setText, spacer } from '../../core/text.js';
import type { Pace } from '../../core/pace.js';
import type { WidgetKind } from '../../core/types.js';
import { type Peripheral, peripheralNews, peripherals } from './peripherals.js';

const LOW = 20;
const MOST_DEVICES = 4;

let pc: BatteryState | null = null;

const pcNews: Source = changed => battery.watch(state => {
  pc = state;
  changed();
});

interface Gauge { name: string; icon: string; percentage: number; detail: string; state: string; }

function pcDetail(state: BatteryState): string {
  if (state.status === 'full') return t('widgets-battery-full');
  if (state.status === 'charging') return state.secondsLeft ? t('widgets-battery-until-full', { length: lengthOf(state.secondsLeft * 1000) }) : t('widgets-battery-charging');
  if (state.status === 'plugged') return t('widgets-battery-plugged');
  return state.secondsLeft ? t('widgets-battery-left', { length: lengthOf(state.secondsLeft * 1000) }) : '';
}

function gauges(): Gauge[] {
  const computer = pc ? [{ name: t('widgets-battery-computer'), icon: 'computer-symbolic', percentage: pc.percentage, detail: pcDetail(pc), state: pcDetail(pc) }] : [];
  const others = peripherals().map((device: Peripheral) => ({ name: device.name, icon: device.icon, percentage: device.percentage, detail: device.name, state: '' }));
  return [...computer, ...others].slice(0, MOST_DEVICES);
}

const ringStyle = (percentage: number) => `kestrel-widget-ring kestrel-widget-battery-ring${percentage <= LOW ? ' low' : ''}`;

function dial(size: number) {
  const ring = new Ring(size, Math.round(size * 0.09));
  const icon = new St.Icon({ style_class: 'kestrel-widget-battery-icon', x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.CENTER });
  const actor = new St.Widget({ layout_manager: new Clutter.BinLayout(), x_align: Clutter.ActorAlign.CENTER });
  actor.add_child(ring.actor);
  actor.add_child(icon);
  const show = (gauge: Gauge) => {
    ring.fill = gauge.percentage / 100;
    ring.actor.style_class = ringStyle(gauge.percentage);
    icon.icon_name = gauge.icon;
  };
  return { actor, show };
}

function list(width: number, pace: Pace): Clutter.Actor {
  const rows = Array.from({ length: MOST_DEVICES }, () => {
    const gauge = dial(Math.round(width * 0.13));
    const name = label('kestrel-widget-event-title');
    const state = label('kestrel-widget-caption');
    const level = label('kestrel-widget-level');
    const actor = row('kestrel-widget-battery-row', [gauge.actor, column('kestrel-widget-event-texts', [name, state], { x_expand: true, y_align: Clutter.ActorAlign.CENTER }), level]);
    return { gauge, name, state, level, actor };
  });
  const empty = label('kestrel-widget-caption', { text: t('widgets-battery-none') });
  const body = column('kestrel-widget-body kestrel-widget-battery-list', [label('kestrel-widget-title', { text: t('widgets-battery') }), ...rows.map(shown => shown.actor), empty, spacer()]);
  follow(body, pace, [pcNews, peripheralNews], () => {
    const shown = gauges();
    empty.visible = !shown.length;
    rows.forEach((line, index) => {
      const gauge = shown[index];
      line.actor.visible = !!gauge;
      if (!gauge) return;
      line.gauge.show(gauge);
      setText(line.name, gauge.name);
      setText(line.state, gauge.state);
      line.state.visible = !!gauge.state;
      setText(line.level, `${gauge.percentage}%`);
    });
  });
  return body;
}

export const batteryWidget: WidgetKind = {
  id: 'battery',
  name: () => t('widgets-battery'),
  category: () => t('widgets-category-system'),
  sizes: ['small', 'wide', 'large'],
  lockScreen: true,
  ground: 'tile',
  defaults: {},
  create: ({ size, width, pace }) => {
    if (size === 'large') return list(width, pace);
    const wide = size === 'wide';
    const ringSize = Math.round(width * (wide ? 0.2 : 0.38));
    if (!wide) {
      const ring = new Ring(ringSize, Math.round(ringSize * 0.094));
      const level = label('kestrel-widget-level');
      const detail = label('kestrel-widget-caption');
      const body = column('kestrel-widget-body', [ring.actor, spacer(), new Fit(level), detail]);
      follow(body, pace, [pcNews, peripheralNews], () => {
        const [shown] = gauges();
        ring.fill = (shown?.percentage ?? 0) / 100;
        ring.actor.style_class = ringStyle(shown?.percentage ?? 100);
        level.visible = !!shown;
        if (shown) setText(level, `${shown.percentage}%`);
        setText(detail, shown?.detail ?? t('widgets-battery-none'));
      });
      return body;
    }
    const slots = Array.from({ length: MOST_DEVICES }, () => {
      const gauge = dial(ringSize);
      const level = label('kestrel-widget-battery-level', { x_align: Clutter.ActorAlign.CENTER });
      const actor = column('kestrel-widget-battery-slot', [gauge.actor, level], { x_expand: true });
      return { gauge, level, actor };
    });
    const empty = label('kestrel-widget-caption', { text: t('widgets-battery-none'), x_expand: true, x_align: Clutter.ActorAlign.CENTER });
    const body = row('kestrel-widget-body kestrel-widget-batteries', [...slots.map(slot => slot.actor), empty]);
    follow(body, pace, [pcNews, peripheralNews], () => {
      const shown = gauges();
      empty.visible = !shown.length;
      slots.forEach((slot, index) => {
        const gauge = shown[index];
        slot.actor.visible = !!gauge;
        if (!gauge) return;
        slot.gauge.show(gauge);
        slot.actor.accessible_name = gauge.name;
        setText(slot.level, `${gauge.percentage}%`);
      });
    });
    return body;
  },
};
