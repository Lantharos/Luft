import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import type { Source } from '../../core/live.js';

Gio._promisify(Gio.File.prototype, 'query_filesystem_info_async');

export interface Room { size: number; free: number; }
export interface Drive extends Room { name: string; icon: Gio.Icon; }

export async function roomOn(file: Gio.File): Promise<Room> {
  const info = await file.query_filesystem_info_async('filesystem::size,filesystem::free', GLib.PRIORITY_LOW, null);
  return { size: info.get_attribute_uint64('filesystem::size'), free: info.get_attribute_uint64('filesystem::free') };
}

export const homeRoom = () => roomOn(Gio.File.new_for_path(GLib.get_home_dir()));

/** The drives plugged in or mounted besides the one the home folder is on. */
export async function otherDrives(): Promise<Drive[]> {
  const mounts = Gio.VolumeMonitor.get().get_mounts().filter(mount => !mount.is_shadowed() && mount.get_root().get_path());
  const found = await Promise.all(mounts.map(async mount => {
    try {
      return { name: mount.get_name(), icon: mount.get_symbolic_icon(), ...await roomOn(mount.get_root()) };
    } catch (error) {
      if (!(error instanceof GLib.Error)) throw error;
      return null;
    }
  }));
  return found.filter((drive): drive is Drive => !!drive?.size);
}

export const driveNews: Source = changed => {
  const monitor = Gio.VolumeMonitor.get();
  const ids = (['mount-added', 'mount-removed', 'mount-changed'] as const).map(signal => monitor.connect(signal, () => changed()));
  return () => ids.forEach(id => monitor.disconnect(id));
};
