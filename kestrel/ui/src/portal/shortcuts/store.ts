import Gio from 'gi://Gio';

interface StoredShortcut { description: string; shortcuts: string[]; chosen?: boolean }
export type AppShortcuts = Record<string, StoredShortcut>;

const KEY = 'global-shortcuts';

export class ShortcutStore {
  private readonly settings = new Gio.Settings({ schema_id: 'com.lantharos.kestrel' });

  app(appId: string): AppShortcuts {
    return this.all()[appId] ?? {};
  }

  save(appId: string, shortcuts: AppShortcuts): void {
    this.settings.set_string(KEY, JSON.stringify({ ...this.all(), [appId]: shortcuts }));
  }

  private all(): Record<string, AppShortcuts> {
    return JSON.parse(this.settings.get_string(KEY));
  }
}
