import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { Segments } from '../../../auth/lockScreen/editor/pages/tiles.js';
import { t } from '../../../shared/i18n/index.js';
import { KESTREL, settingsOf } from '../look/settings.js';
import { SwitchRow } from '../rows.js';
import { Sheet } from '../sheets/sheet.js';
import { HourStepper } from './hourStepper.js';

type Schedule = 'sunset' | 'custom';

/** When Auto turns dark, and whether its nights are pure black. */
export function colourSheet(): Sheet {
  const settings = settingsOf(KESTREL);
  const schedules = new Segments<Schedule>([
    { value: 'sunset', label: t('customise-schedule-sunset') },
    { value: 'custom', label: t('customise-schedule-custom') },
  ], schedule => settings.set_string('dark-schedule', schedule));
  schedules.actor.x_align = Clutter.ActorAlign.START;
  const darkFrom = new HourStepper(t('customise-dark-from'), hours => settings.set_double('dark-schedule-from', hours));
  const lightFrom = new HourStepper(t('customise-light-from'), hours => settings.set_double('dark-schedule-to', hours));
  const pureBlack = new SwitchRow(t('customise-pure-black-night'), () => settings.get_boolean('pure-black'), on => settings.set_boolean('pure-black', on));
  const list = new St.BoxLayout({ style_class: 'kestrel-customise-sheet-list', orientation: Clutter.Orientation.VERTICAL });
  for (const part of [schedules.actor, darkFrom.actor, lightFrom.actor, pureBlack.actor]) list.add_child(part);
  const sync = () => {
    const chosen = settings.get_string('dark-schedule') as Schedule | 'off';
    schedules.sync(chosen === 'custom' ? 'custom' : 'sunset');
    darkFrom.actor.visible = lightFrom.actor.visible = chosen === 'custom';
    darkFrom.sync(settings.get_double('dark-schedule-from'));
    lightFrom.sync(settings.get_double('dark-schedule-to'));
    pureBlack.sync();
  };
  sync();
  return new Sheet(t('customise-auto'), list, { sync, fitted: true });
}
