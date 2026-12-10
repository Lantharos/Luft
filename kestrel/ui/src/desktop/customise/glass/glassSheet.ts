import Clutter from 'gi://Clutter';
import St from 'gi://St';

import type { Bakery } from '../../../auth/lockScreen/editor/pages/bakery.js';
import { t } from '../../../shared/i18n/index.js';
import { GLASS, settingsOf } from '../look/settings.js';
import { heading, SwitchRow } from '../rows.js';
import { Sheet } from '../sheets/sheet.js';
import { GlassChoices } from './glassChoices.js';

/** The rarer glass choices: what widgets and see-through windows are made of, and what glass blurs. */
export function glassSheet(bakery: Bakery): Sheet {
  const settings = settingsOf(GLASS);
  const widgets = new GlassChoices('widgets', bakery);
  const seeThrough = new GlassChoices('see-through', bakery);
  const wallpaperOnly = new SwitchRow(t('customise-glass-wallpaper-only'), () => settings.get_string('blurs') === 'wallpaper',
    on => settings.set_string('blurs', on ? 'wallpaper' : 'everything'));
  const powerSaver = new SwitchRow(t('customise-glass-power-saver'), () => settings.get_boolean('wallpaper-on-power-saver'),
    on => settings.set_boolean('wallpaper-on-power-saver', on));
  const list = new St.BoxLayout({ style_class: 'kestrel-customise-sheet-list', orientation: Clutter.Orientation.VERTICAL });
  for (const part of [heading(t('customise-glass-widgets')), widgets.actor, heading(t('customise-glass-see-through')), seeThrough.actor, heading(t('customise-glass-blurs')), wallpaperOnly.actor, powerSaver.actor])
    list.add_child(part);
  const sync = () => {
    widgets.sync();
    seeThrough.sync();
    wallpaperOnly.sync();
    powerSaver.actor.visible = settings.get_string('blurs') === 'everything';
    powerSaver.sync();
  };
  sync();
  return new Sheet(t('customise-glass'), list, { sync, fitted: true });
}
