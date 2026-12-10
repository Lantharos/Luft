import Gio from 'gi://Gio';

import { t } from '../../../shared/i18n/index.js';
import { openUriAsync } from '../../../shared/apps/launch.js';
import { themedIcon } from '../icons.js';
import type { SearchItem } from '../item.js';

export const WEB_ENGINES = {
  duckduckgo: { name: 'DuckDuckGo', address: 'https://duckduckgo.com/?q=' },
  google: { name: 'Google', address: 'https://www.google.com/search?q=' },
  bing: { name: 'Bing', address: 'https://www.bing.com/search?q=' },
  brave: { name: 'Brave Search', address: 'https://search.brave.com/search?q=' },
  ecosia: { name: 'Ecosia', address: 'https://www.ecosia.org/search?q=' },
  startpage: { name: 'Startpage', address: 'https://www.startpage.com/do/search?q=' },
  kagi: { name: 'Kagi', address: 'https://kagi.com/search?q=' },
} satisfies Record<string, { name: string; address: string }>;

export type WebEngine = keyof typeof WEB_ENGINES;

export class WebSearch {
  private readonly settings = new Gio.Settings({ schema_id: 'com.lantharos.kestrel' });

  constructor(private readonly close: () => void) {}

  item(text: string): SearchItem {
    const engine = WEB_ENGINES[this.settings.get_string('search-web-engine') as WebEngine];
    return {
      key: 'web', title: t('gust-search-web', { query: text }), description: engine.name, icon: themedIcon('web-browser-symbolic'),
      activate: () => {
        this.close();
        openUriAsync(`${engine.address}${encodeURIComponent(text)}`)
          .catch(error => console.warn(`The web search could not be opened: ${error}`));
      },
    };
  }
}
