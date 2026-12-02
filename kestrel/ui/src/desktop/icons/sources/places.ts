import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import type { DesktopObject, Entry, Section } from './entry.js';
import { ONE_CELL } from '../model/placement.js';
import { t } from '../../../shared/i18n/index.js';

Gio._promisify(Gio.File.prototype, 'query_info_async');

export const HOME = 'home';
export const TRASH = 'trash';
const TRASH_URI = 'trash:///';
const ITEM_COUNT = 'trash::item-count';

function place(id: string, section: Section, name: string, file: Gio.File, icon: string, object: DesktopObject): Entry {
  return {
    id, span: ONE_CELL, section, name, file, icon: new Gio.ThemedIcon({ name: icon }), tone: 'place', object, mark: null, tint: null, contentType: 'inode/directory',
    modified: 0, folder: true, picture: null, editable: false, lockedSuffix: null, storage: null, signature: `${name}\n${object}`,
  };
}

export class TrashSource {
  readonly file = Gio.File.new_for_uri(TRASH_URI);
  private readonly cancellable = new Gio.Cancellable();
  private readonly monitor = this.file.monitor_directory(Gio.FileMonitorFlags.NONE, this.cancellable);
  items = 0;

  constructor(private readonly changed: () => void) {
    this.monitor.connect('changed', () => void this.count());
    void this.count();
  }

  private async count(): Promise<void> {
    try {
      const info = await this.file.query_info_async(ITEM_COUNT, Gio.FileQueryInfoFlags.NONE, GLib.PRIORITY_DEFAULT, this.cancellable);
      const items = info.get_attribute_uint32(ITEM_COUNT);
      const emptied = !items !== !this.items;
      this.items = items;
      if (emptied) this.changed();
    } catch (error) {
      if (!(error as GLib.Error).matches(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED)) throw error;
    }
  }

  get entry(): Entry {
    return place(TRASH, 'trash', t('desktop-icons-trash'), this.file, 'user-trash-symbolic', this.items ? 'trash-full' : 'trash');
  }

  destroy(): void {
    this.cancellable.cancel();
    this.monitor.cancel();
  }
}

export const homeEntry = (): Entry => place(HOME, 'home', t('desktop-icons-home'), Gio.File.new_for_path(GLib.get_home_dir()), 'user-home-symbolic', 'home');
