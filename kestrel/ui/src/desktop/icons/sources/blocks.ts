import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

const UDISKS = 'org.freedesktop.UDisks2';
const BLOCK = `${UDISKS}.Block`;
const PARTITION = `${UDISKS}.Partition`;
const FILESYSTEM = `${UDISKS}.Filesystem`;
const DRIVE = `${UDISKS}.Drive`;
const SMALL = 2 * 1024 ** 3;
const HIDDEN_TYPES = new Set([
  'c12a7328-f81f-11d2-ba4b-00a0c93ec93b',
  '21686148-6449-6e6f-744e-656564454649',
  'e3c9e316-0b5c-4db8-817d-f92df00215ae',
  'de94bba4-06d1-4d40-a16a-bfd50179d6ac',
  '0657fd6d-a4ab-43c4-84e5-0933c84b4f4f',
  '0xef', '0x27', '0x82',
]);
const SYSTEM_FOLDERS = ['boot', 'efi', 'sysroot', 'var', 'etc', 'usr'];

export interface Block {
  hidden: boolean;
  unnamedWindows: boolean;
}

const text = (bytes: GLib.Variant | null) => bytes ? new TextDecoder().decode(bytes.deepUnpack<Uint8Array>()).replace(/\0+$/, '') : '';

function systemPath(path: string): boolean {
  const root = GLib.getenv('LUFT_SYSTEM_ROOT') ?? '/';
  if (path === root) return true;
  return SYSTEM_FOLDERS.some(folder => {
    const system = GLib.build_filenamev([root, folder]);
    return path === system || path.startsWith(`${system}/`);
  });
}

export const isSystemMount = (mount: Gio.Mount): boolean => !!mount.get_root().get_path() && systemPath(mount.get_root().get_path()!);

export class Blocks {
  private manager: Gio.DBusObjectManagerClient | null = null;
  private signals: number[] = [];
  private readonly cancellable = new Gio.Cancellable();

  constructor(private readonly changed: () => void) {
    Gio.DBusObjectManagerClient.new_for_bus(Gio.BusType.SYSTEM, Gio.DBusObjectManagerClientFlags.NONE, UDISKS, '/org/freedesktop/UDisks2',
      null, this.cancellable, (_source, result) => {
        try {
          this.manager = Gio.DBusObjectManagerClient.new_for_bus_finish(result);
        } catch (error) {
          if ((error as GLib.Error).matches(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED)) return;
          throw error;
        }
        this.signals = [
          this.manager.connect('object-added', () => this.changed()),
          this.manager.connect('object-removed', () => this.changed()),
          this.manager.connect('interface-proxy-properties-changed', () => this.changed()),
        ];
        this.changed();
      });
  }

  get loaded(): boolean {
    return !!this.manager;
  }

  private proxy(object: Gio.DBusObject, name: string): Gio.DBusProxy | null {
    return object.get_interface(name) as Gio.DBusProxy | null;
  }

  of(device: string | null): Block | null {
    if (!device || !this.manager) return null;
    for (const object of this.manager.get_objects()) {
      const block = this.proxy(object, BLOCK);
      if (!block || text(block.get_cached_property('Device')) !== device) continue;
      const property = <T>(proxy: Gio.DBusProxy | null, name: string): T | undefined => proxy?.get_cached_property(name)?.deepUnpack<T>();
      const partition = this.proxy(object, PARTITION);
      const filesystem = this.proxy(object, FILESYSTEM);
      const drivePath = property<string>(block, 'Drive') ?? '/';
      const drive = drivePath !== '/' ? this.manager.get_interface(drivePath, DRIVE) as Gio.DBusProxy | null : null;
      const removable = !!property<boolean>(drive, 'Removable') || !!property<boolean>(drive, 'MediaRemovable');
      const label = property<string>(block, 'IdLabel') ?? '';
      const points = filesystem?.get_cached_property('MountPoints');
      const mounts = Array.from({ length: points?.n_children() ?? 0 }, (_, index) => text(points!.get_child_value(index)));
      const hidden = HIDDEN_TYPES.has((property<string>(partition, 'Type') ?? '').toLowerCase())
        || property<string>(block, 'IdUsage') !== 'filesystem'
        || !!property<boolean>(block, 'HintIgnore')
        || mounts.some(systemPath)
        || (!label && !removable && Number(property<bigint>(block, 'Size') ?? 0) < SMALL);
      return { hidden, unnamedWindows: !label && property<string>(block, 'IdType') === 'ntfs' };
    }
    return null;
  }

  destroy(): void {
    this.cancellable.cancel();
    for (const id of this.signals) this.manager!.disconnect(id);
  }
}
