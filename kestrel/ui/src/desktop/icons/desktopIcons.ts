import type Clutter from 'gi://Clutter';

import { DesktopPreferences, type PreferenceKey } from './preferences.js';
import { ShownDesktop, type DesktopIconsHost } from './shownDesktop.js';

export type { DesktopIconsHost } from './shownDesktop.js';

export class DesktopIcons {
  private readonly preferences = new DesktopPreferences(key => this.changed(key));
  private shown: ShownDesktop | null = null;
  private visible = true;

  constructor(private readonly host: DesktopIconsHost) {
    this.follow();
  }

  private changed(key: PreferenceKey): void {
    if (key === 'icons') this.follow();
    else this.shown?.preferenceChanged(key);
  }

  private follow(): void {
    if (this.preferences.on && !this.shown) {
      this.shown = new ShownDesktop(this.host, this.preferences);
      this.shown.setVisible(this.visible);
    } else if (!this.preferences.on && this.shown) {
      this.shown.destroy();
      this.shown = null;
    }
  }

  get actor(): Clutter.Actor | null {
    return this.shown?.actor ?? null;
  }

  get ready(): Promise<void> {
    return this.shown?.ready ?? Promise.resolve();
  }

  sync(visible: boolean): void {
    this.visible = visible;
    this.shown?.setVisible(visible);
  }

  blockedChanged(): void {
    this.shown?.render();
  }

  monitorsChanged(): void {
    this.shown?.monitorsChanged();
  }

  destroy(): void {
    this.shown?.destroy();
    this.preferences.destroy();
  }
}
