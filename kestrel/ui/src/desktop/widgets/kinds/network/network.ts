import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

import { t } from '../../../../shared/i18n/index.js';
import { Fit } from '../../core/fit.js';
import { follow } from '../../core/live.js';
import { column, label, row, setText, spacer } from '../../core/text.js';
import type { WidgetKind } from '../../core/types.js';
import { type Connection, connectionNews, primaryConnection } from './connection.js';
import { TrafficGraph } from './graph.js';
import { trafficNews, trafficOf } from './traffic.js';

const rateOf = (bytes: number | undefined) => t('widgets-network-rate', { size: GLib.format_size(Math.round(bytes ?? 0)) });

function rate(icon: string, style: string) {
  const text = label(style);
  return { text, actor: row('kestrel-widget-network-rate', [new St.Icon({ icon_name: icon, style_class: 'kestrel-widget-network-arrow', y_align: Clutter.ActorAlign.CENTER }), text]) };
}

function speedOf(megabits: number): string {
  return megabits >= 1000 ? t('widgets-network-gigabits', { speed: +(megabits / 1000).toFixed(1) }) : t('widgets-network-megabits', { speed: Math.round(megabits) });
}

function details() {
  const captions = [
    ['signal', 'widgets-network-signal'],
    ['speed', 'widgets-network-speed'],
    ['address', 'widgets-network-address'],
    ['today', 'widgets-network-today'],
  ] as const;
  const rows = captions.map(([key, caption]) => {
    const value = label('kestrel-widget-network-value');
    const actor = row('kestrel-widget-network-detail', [label('kestrel-widget-caption', { text: t(caption), x_expand: true }), value]);
    return { key, value, actor };
  });
  const show = (connection: Connection | null, today: number | null) => {
    const values = {
      signal: typeof connection?.strength === 'number' ? `${connection.strength}%` : null,
      speed: connection?.speed ? speedOf(connection.speed) : null,
      address: connection?.addresses[0] ?? null,
      today: today === null ? null : GLib.format_size(today),
    };
    for (const { key, value, actor } of rows) {
      actor.visible = values[key] !== null;
      setText(value, values[key] ?? '');
    }
  };
  return { actor: column('kestrel-widget-network-details', rows.map(shown => shown.actor)), show };
}

export const network: WidgetKind = {
  id: 'network',
  name: () => t('widgets-network'),
  category: () => t('widgets-category-system'),
  sizes: ['small', 'wide', 'large'],
  lockScreen: false,
  ground: 'tile',
  defaults: {},
  create: ({ size, pace }) => {
    const small = size === 'small';
    const icon = new St.Icon({ style_class: small ? 'kestrel-widget-network-icon' : 'kestrel-widget-network-icon-inline', x_align: Clutter.ActorAlign.START, y_align: Clutter.ActorAlign.CENTER });
    const name = label('kestrel-widget-title', { x_expand: !small });
    const down = rate('go-down-symbolic', small ? 'kestrel-widget-level' : 'kestrel-widget-network-figure');
    const up = rate('go-up-symbolic', 'kestrel-widget-network-figure');
    const graph = small ? null : new TrafficGraph();
    const more = size === 'large' ? details() : null;
    const body = small
      ? column('kestrel-widget-body', [icon, spacer(), new Fit(name), new Fit(down.actor), up.actor])
      : column('kestrel-widget-body', [row('kestrel-widget-header', [icon, name]), graph?.actor ?? spacer(), row('kestrel-widget-network-rates', [down.actor, spacer(), up.actor]),
        ...more ? [more.actor] : []]);
    follow(body, pace, [connectionNews, trafficNews], () => {
      const connection = primaryConnection();
      const traffic = trafficOf(pace.saving);
      icon.icon_name = connection?.icon ?? 'network-offline-symbolic';
      setText(name, connection?.name ?? t('widgets-network-offline'));
      for (const shown of [down.actor, up.actor]) shown.visible = !!connection;
      setText(down.text, rateOf(traffic.down.at(-1)));
      setText(up.text, rateOf(traffic.up.at(-1)));
      graph?.show(traffic);
      more?.show(connection, traffic.today);
    });
    return body;
  },
};
