import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { t } from '../../../shared/i18n/index.js';
import { WEB_ENGINES, type WebEngine } from '../../../surfaces/search/providers/web.js';
import { KESTREL, settingsOf } from '../look/settings.js';
import { heading, PickList, SwitchRow } from '../rows.js';
import { Sheet } from './sheet.js';

/** Gust's rarer options: pinning new apps, its button, and where it looks up the web. */
export function gustSheet(): Sheet {
  const settings = settingsOf(KESTREL);
  const engines = new PickList<WebEngine>(Object.entries(WEB_ENGINES).map(([value, { name }]) => ({ value: value as WebEngine, label: name })),
    () => settings.get_string('search-web-engine') as WebEngine, engine => settings.set_string('search-web-engine', engine));
  const toggles = [
    new SwitchRow(t('customise-gust-pin-new'), () => settings.get_boolean('gust-pin-new-apps'), on => settings.set_boolean('gust-pin-new-apps', on)),
    new SwitchRow(t('customise-gust-button'), () => settings.get_boolean('taskbar-gust-button'), on => settings.set_boolean('taskbar-gust-button', on)),
  ];
  const list = new St.BoxLayout({ style_class: 'kestrel-customise-sheet-list', orientation: Clutter.Orientation.VERTICAL });
  for (const toggle of toggles) list.add_child(toggle.actor);
  list.add_child(heading(t('customise-gust-web')));
  list.add_child(engines.actor);
  const sync = () => {
    for (const toggle of toggles) toggle.sync();
    engines.sync();
  };
  return new Sheet(t('customise-gust'), list, { sync, fitted: true });
}
