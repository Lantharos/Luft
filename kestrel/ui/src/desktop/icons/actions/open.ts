import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';

import { notifyError } from '../../../core/main.js';
import { launch, openUriAsync } from '../../../shared/apps/launch.js';
import { t } from '../../../shared/i18n/index.js';
import { ShellMountOperation } from '../../../system/hardware/drives/mountOperation.js';
import type { Entry, Storage } from '../sources/entry.js';
import { TRASH } from '../sources/places.js';

Gio._promisify(Gio.Volume.prototype, 'mount');
Gio._promisify(Gio.Drive.prototype, 'eject_with_operation');
Gio._promisify(Gio.Mount.prototype, 'unmount_with_operation');
Gio._promisify(Gio.Mount.prototype, 'eject_with_operation');

const FILE_MANAGER = 'com.lantharos.rover.desktop';

export function reportFailure(title: string): (error: unknown) => void {
  return error => {
    if (error instanceof GLib.Error && error.matches(Gio.IOErrorEnum, Gio.IOErrorEnum.FAILED_HANDLED)) return;
    notifyError(title, error instanceof Error || error instanceof GLib.Error ? error.message : String(error));
  };
}

async function withOperation<T>(volume: Gio.Volume | null, run: (operation: Gio.MountOperation | null) => Promise<T>): Promise<T> {
  const operation = volume ? new ShellMountOperation(volume) : null;
  try {
    return await run(operation?.mountOp ?? null);
  } finally {
    operation?.close();
  }
}

async function mounted(storage: Storage): Promise<Gio.File> {
  if (storage.mount) return storage.mount.get_default_location();
  const volume = storage.volume!;
  await withOperation(volume, operation => volume.mount(Gio.MountMountFlags.NONE, operation, null));
  return volume.get_mount()!.get_default_location();
}

export const fileManager = (): Gio.AppInfo | null => Shell.AppSystem.get_default().lookup_app(FILE_MANAGER)?.get_app_info() ?? null;

async function openOne(entry: Entry): Promise<void> {
  if (entry.id === TRASH) {
    const rover = fileManager();
    if (rover) launch(rover, [entry.file!.get_uri()]);
    return;
  }
  const location = entry.storage ? await mounted(entry.storage) : entry.file!;
  await openUriAsync(location.get_uri());
}

export function open(entries: readonly Entry[]): void {
  for (const entry of entries) openOne(entry).catch(reportFailure(t('desktop-icons-open-failed', { name: entry.name })));
}

export function openWith(app: Gio.AppInfo, entries: readonly Entry[]): void {
  launch(app, entries.map(entry => entry.file!.get_uri()));
}

export function appsFor(entries: readonly Entry[]): Gio.AppInfo[] {
  const [first, ...rest] = entries.map(entry => Gio.AppInfo.get_all_for_type(entry.contentType).filter(app => app.should_show()));
  return (first ?? []).filter(app => rest.every(apps => apps.some(other => other.get_id() === app.get_id())));
}

export function ejectable(storage: Storage): boolean {
  return !!storage.mount?.can_unmount() || !!storage.volume?.get_drive()?.can_eject() || !!storage.mount?.can_eject();
}

export function eject(entry: Entry): void {
  const { mount, volume } = entry.storage!;
  const drive = volume?.get_drive() ?? mount?.get_drive() ?? null;
  const flags = Gio.MountUnmountFlags.NONE;
  void withOperation(volume, operation => {
    if (drive?.can_eject()) return drive.eject_with_operation(flags, operation, null);
    if (mount?.can_eject()) return mount.eject_with_operation(flags, operation, null);
    return mount!.unmount_with_operation(flags, operation, null);
  }).catch(reportFailure(t('desktop-icons-eject-failed', { name: entry.name })));
}
