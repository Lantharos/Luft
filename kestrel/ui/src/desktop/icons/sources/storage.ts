import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import { t } from '../../../shared/i18n/index.js';
import { Blocks, isSystemMount } from './blocks.js';
import type { DesktopObject, Entry } from './entry.js';
import { ONE_CELL } from '../model/placement.js';

const SIGNALS = ['mount-added', 'mount-removed', 'mount-changed', 'volume-added', 'volume-removed', 'volume-changed'] as const;

export interface StorageKinds { drives: boolean; network: boolean; }

const isNetwork = (mount: Gio.Mount | null, volume: Gio.Volume | null) =>
  volume?.get_identifier('class') === 'network' || (!!mount && !mount.get_root().has_uri_scheme('file'));

function objectOf(mount: Gio.Mount | null, volume: Gio.Volume | null, icon: Gio.Icon): DesktopObject {
  if (isNetwork(mount, volume)) return 'network';
  const names = icon instanceof Gio.ThemedIcon ? icon.get_names().join(' ') : '';
  if (names.includes('optical')) return 'disc';
  const drive = volume?.get_drive() ?? mount?.get_drive() ?? null;
  return drive?.is_removable() || names.includes('usb') || names.includes('removable') ? 'usb' : 'disk';
}

function entryOf(mount: Gio.Mount | null, volume: Gio.Volume | null, windows = false): Entry {
  const source = mount ?? volume!;
  const id = volume ? `volume:${volume.get_uuid() ?? volume.get_identifier('unix-device') ?? volume.get_name()}` : `mount:${mount!.get_root().get_uri()}`;
  const name = windows ? t('desktop-icons-windows') : source.get_name();
  return {
    id,
    span: ONE_CELL,
    section: 'drives',
    name,
    file: mount?.get_default_location() ?? null,
    icon: source.get_symbolic_icon(),
    tone: 'drive',
    object: objectOf(mount, volume, source.get_symbolic_icon()),
    mark: null,
    tint: null,
    contentType: 'inode/directory',
    modified: 0,
    folder: !!mount,
    picture: null,
    editable: false,
    lockedSuffix: null,
    storage: { mount, volume },
    signature: [name, mount ? 'mounted' : 'away', source.get_symbolic_icon().to_string()].join('\n'),
  };
}

export class StorageSource {
  private readonly monitor = Gio.VolumeMonitor.get();
  private readonly signals: number[];
  private readonly blocks = new Blocks(() => this.queue());
  private later = 0;

  constructor(private readonly changed: () => void) {
    this.signals = SIGNALS.map(signal => this.monitor.connect(signal, () => this.queue()));
  }

  get loaded(): boolean {
    return this.blocks.loaded;
  }

  private queue(): void {
    this.later ||= GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
      this.later = 0;
      this.changed();
      return GLib.SOURCE_REMOVE;
    });
  }

  entries(kinds: StorageKinds): Entry[] {
    const shown = (mount: Gio.Mount | null, volume: Gio.Volume | null) => isNetwork(mount, volume) ? kinds.network : kinds.drives;
    const volumes = this.monitor.get_volumes().flatMap(volume => {
      const mount = volume.get_mount();
      const block = this.blocks.of(volume.get_identifier('unix-device'));
      if (block?.hidden || (mount && isSystemMount(mount)) || !shown(mount, volume)) return [];
      return [entryOf(mount, volume, block?.unnamedWindows)];
    });
    const loose = this.monitor.get_mounts().filter(mount => !mount.get_volume() && !mount.is_shadowed() && !isSystemMount(mount) && shown(mount, null)).map(mount => entryOf(mount, null));
    return [...volumes, ...loose];
  }

  destroy(): void {
    if (this.later) GLib.Source.remove(this.later);
    for (const id of this.signals) this.monitor.disconnect(id);
    this.blocks.destroy();
  }
}
