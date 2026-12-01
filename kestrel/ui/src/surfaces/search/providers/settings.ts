import Gio from 'gi://Gio';

import { onLocaleChanged, t } from '../../../shared/i18n/index.js';
import { launchHistory } from '../../../shared/apps/launchHistory.js';
import { openSettings, SETTINGS_PAGES, type SettingsPage, settingsPageKeywords, settingsPageTitle } from '../../../system/settingsPages.js';
import { allowsSettingsPage } from '../../../system/confinement.js';
import { organizationPolicy } from '../../../system/policy.js';
import { themedIcon } from '../icons.js';
import type { Ranked, SearchItem } from '../item.js';
import { rank, searchable, type Query, type Searchable } from '../ranking.js';

const LIMIT = 4;
const BIAS = 0.4;

function description(page: SettingsPage): string {
  const [panel, section] = page.id.split('/');
  if (!section) return t('gust-search-settings-page');
  const parent = SETTINGS_PAGES.find(candidate => candidate.id === panel)!;
  return t('gust-search-settings-section', { page: settingsPageTitle(parent, t) });
}

const copilotKeySeen = new Gio.Settings({ schema_id: 'com.lantharos.kestrel.copilot-key' }).get_boolean('seen');

let pages: ({ page: SettingsPage } & Searchable)[] | null = null;
onLocaleChanged(() => (pages = null));

export class SettingsResults {
  constructor(private readonly close: () => void) {}

  find(search: Query, launches: (key: string) => number): Ranked[] {
    pages ??= SETTINGS_PAGES.map(page => searchable({ page }, `setting:${page.id}`, settingsPageTitle(page, t), settingsPageKeywords(page, copilotKeySeen)));
    const hidden = organizationPolicy().hiddenSettings;
    const shown = pages.filter(({ page }) => !hidden.includes(page.id) && !hidden.includes(page.id.split('/')[0]) && allowsSettingsPage(page.id));
    return rank(shown, search, BIAS, launches).slice(0, LIMIT).map(({ entry, score }) => ({ item: this.item(entry.page, entry.key), score }));
  }

  private item(page: SettingsPage, key: string): SearchItem {
    return {
      key, title: settingsPageTitle(page, t), description: description(page),
      icon: themedIcon(page.symbol),
      activate: () => {
        launchHistory.record(key);
        this.close();
        openSettings(page.id);
      },
    };
  }
}
