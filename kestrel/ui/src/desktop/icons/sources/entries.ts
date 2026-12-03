import GLib from 'gi://GLib';

import type { DesktopPreferences, Sort } from '../preferences.js';
import { DesktopFolder } from './desktopFolder.js';
import type { Entry } from './entry.js';
import { homeEntry, TrashSource } from './places.js';
import { StorageSource } from './storage.js';

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

const byName = (a: Entry, b: Entry) => collator.compare(a.name, b.name);
const foldersFirst = (a: Entry, b: Entry) => Number(b.folder) - Number(a.folder);

const ORDER: Record<Sort, (a: Entry, b: Entry) => number> = {
  name: (a, b) => foldersFirst(a, b) || byName(a, b),
  kind: (a, b) => foldersFirst(a, b) || a.tone.localeCompare(b.tone) || collator.compare(a.contentType, b.contentType) || byName(a, b),
  modified: (a, b) => b.modified - a.modified || byName(a, b),
};

export class DesktopEntries {
  readonly folder: DesktopFolder;
  private readonly storage: StorageSource;
  private trashSource: TrashSource | null = null;
  private later = 0;
  private shownFirst: (() => void) | null = null;
  /** Settles once the desktop folder and the drives first reach the desktop. */
  readonly ready = new Promise<void>(resolve => (this.shownFirst = resolve));

  constructor(private readonly preferences: DesktopPreferences, private readonly changed: () => void) {
    this.folder = new DesktopFolder(() => this.queue());
    this.storage = new StorageSource(() => this.queue());
    this.sync();
  }

  get trash(): TrashSource | null {
    return this.trashSource;
  }

  sync(): void {
    if (this.preferences.trash && !this.trashSource) this.trashSource = new TrashSource(() => this.queue());
    if (!this.preferences.trash && this.trashSource) {
      this.trashSource.destroy();
      this.trashSource = null;
    }
    this.queue();
  }

  private queue(): void {
    this.later ||= GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
      this.later = 0;
      this.changed();
      if (this.folder.loaded && this.storage.loaded) {
        this.shownFirst?.();
        this.shownFirst = null;
      }
      return GLib.SOURCE_REMOVE;
    });
  }

  list(): Entry[] {
    const files = this.folder.all.sort(ORDER[this.preferences.sort]);
    return [
      ...this.preferences.home ? [homeEntry()] : [],
      ...this.storage.entries(this.preferences.storage).sort(byName),
      ...files,
      ...this.trashSource ? [this.trashSource.entry] : [],
    ];
  }

  destroy(): void {
    if (this.later) GLib.Source.remove(this.later);
    this.folder.destroy();
    this.storage.destroy();
    this.trashSource?.destroy();
  }
}
