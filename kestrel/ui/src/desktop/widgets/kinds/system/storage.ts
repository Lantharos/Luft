import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

import { t } from '../../../../shared/i18n/index.js';
import { follow } from '../../core/live.js';
import { column, label, setText, spacer } from '../../core/text.js';
import { every } from '../../core/ticker.js';
import type { WidgetKind } from '../../core/types.js';

Gio._promisify(Gio.File.prototype, 'query_filesystem_info_async');

const CHECK_EVERY_S = 600;

export const storage: WidgetKind = {
  id: 'storage',
  name: () => t('widgets-storage'),
  category: () => t('widgets-category-system'),
  sizes: ['small'],
  lockScreen: false,
  ground: 'tile',
  defaults: {},
  create: ({ pace }) => {
    const track = new St.Widget({ style_class: 'kestrel-widget-bar', x_expand: true, layout_manager: new Clutter.BinLayout() });
    const used = new St.Widget({ style_class: 'kestrel-widget-bar-fill', x_align: Clutter.ActorAlign.START, y_expand: true });
    track.add_child(used);
    const free = label('kestrel-widget-level');
    const total = label('kestrel-widget-caption');
    const body = column('kestrel-widget-body', [track, spacer(), free, total]);
    let share = 0;
    track.connect('notify::width', () => (used.width = Math.round(track.width * share)));
    follow(body, pace, [every(CHECK_EVERY_S)], async () => {
      const info = await Gio.File.new_for_path(GLib.get_home_dir()).query_filesystem_info_async('filesystem::size,filesystem::free', GLib.PRIORITY_LOW, null);
      const size = info.get_attribute_uint64('filesystem::size');
      const left = info.get_attribute_uint64('filesystem::free');
      share = size ? 1 - left / size : 0;
      used.width = Math.round(track.width * share);
      setText(free, GLib.format_size(left));
      setText(total, t('widgets-storage-free-of', { size: GLib.format_size(size) }));
    });
    return body;
  },
};
