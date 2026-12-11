import Clutter from 'gi://Clutter';
import St from 'gi://St';

import * as Main from '../../../core/main.js';
import { t } from '../../../shared/i18n/index.js';
import { KESTREL, settingsOf } from '../look/settings.js';
import type { GlassHost } from '../glass/glassChoices.js';
import { heading, SegmentsRow, SwitchRow } from '../rows.js';
import { Sheet } from './sheet.js';

type AutoHide = 'never' | 'always' | 'windows';

/** The taskbar's rarer options: its glass, hiding it, what it lists, and the displays it's on. */
export function taskbarSheet(glassHost: GlassHost): Sheet {
  const settings = settingsOf(KESTREL);
  const toggle = (label: string, key: string) => new SwitchRow(t(label), () => settings.get_boolean(key), on => settings.set_boolean(key, on));
  const shown = toggle('customise-taskbar-shown', 'taskbar-shown');
  const autoHide = new SegmentsRow<AutoHide>(t('customise-taskbar-auto-hide'), [
    { value: 'never', label: t('customise-taskbar-hide-never') },
    { value: 'windows', label: t('customise-taskbar-hide-windows') },
    { value: 'always', label: t('customise-taskbar-hide-always') },
  ], () => settings.get_string('taskbar-auto-hide') as AutoHide, value => settings.set_string('taskbar-auto-hide', value));
  const listed = [
    toggle('customise-taskbar-pinned', 'taskbar-show-pinned'),
    toggle('customise-taskbar-badges', 'taskbar-badges'),
    toggle('customise-taskbar-flash', 'taskbar-flash'),
    toggle('customise-taskbar-per-workspace', 'taskbar-windows-per-workspace'),
    toggle('customise-gust-button', 'taskbar-gust-button'),
  ];
  const everyDisplay = new SwitchRow(t('customise-taskbar-every-display'), () => settings.get_string('taskbar-displays') === 'all',
    on => settings.set_string('taskbar-displays', on ? 'all' : 'primary'));
  const perDisplay = toggle('customise-taskbar-per-display', 'taskbar-windows-per-display');
  const glassHeading = heading(t('customise-glass'));
  const glass = glassHost.choices('taskbar');
  const list = new St.BoxLayout({ style_class: 'kestrel-customise-sheet-list', orientation: Clutter.Orientation.VERTICAL });
  list.add_child(glassHeading);
  list.add_child(glass.actor);
  list.add_child(heading(t('customise-taskbar')));
  for (const row of [shown, autoHide, ...listed, everyDisplay, perDisplay]) list.add_child(row.actor);
  const sync = () => {
    const visible = settings.get_boolean('taskbar-shown');
    const displays = Main.layoutManager.monitors.length > 1;
    glassHeading.visible = glass.actor.visible = settings.get_string('taskbar-look') === 'glass';
    glass.sync();
    for (const row of [shown, autoHide, ...listed, everyDisplay, perDisplay]) row.sync();
    autoHide.actor.visible = visible;
    for (const row of listed) row.actor.visible = visible;
    everyDisplay.actor.visible = visible && displays;
    perDisplay.actor.visible = visible && displays && settings.get_string('taskbar-displays') === 'all';
  };
  sync();
  return new Sheet(t('customise-taskbar'), list, { sync, fitted: true });
}
