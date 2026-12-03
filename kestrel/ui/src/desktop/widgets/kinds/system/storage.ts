import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import { t } from '../../../../shared/i18n/index.js';
import { BarLevel } from '../../../../shared/widgets/barLevel.js';
import { Fit } from '../../core/fit.js';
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
  create: ({ pace, firstContent }) => {
    const track = new BarLevel({ style_class: 'kestrel-slider kestrel-widget-bar', x_expand: true });
    const free = label('kestrel-widget-level');
    const total = label('kestrel-widget-caption');
    const body = column('kestrel-widget-body', [track, spacer(), new Fit(free), total]);
    firstContent(follow(body, pace, [every(CHECK_EVERY_S)], async () => {
      const info = await Gio.File.new_for_path(GLib.get_home_dir()).query_filesystem_info_async('filesystem::size,filesystem::free', GLib.PRIORITY_LOW, null);
      const size = info.get_attribute_uint64('filesystem::size');
      const left = info.get_attribute_uint64('filesystem::free');
      track.value = size ? 1 - left / size : 0;
      setText(free, GLib.format_size(left));
      setText(total, t('widgets-storage-free-of', { size: GLib.format_size(size) }));
    }));
    return body;
  },
};
