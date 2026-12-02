import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import { fileId, type Entry } from './entry.js';
import { decodesAsPicture, toneOf } from './kinds.js';
import { ONE_CELL } from '../model/placement.js';

Gio._promisify(Gio.File.prototype, 'enumerate_children_async');
Gio._promisify(Gio.FileEnumerator.prototype, 'next_files_async');
Gio._promisify(Gio.File.prototype, 'query_info_async');
Gio._promisify(Gio.File.prototype, 'make_directory_async');

const ATTRIBUTES = [
  'standard::name', 'standard::display-name', 'standard::type', 'standard::content-type', 'standard::symbolic-icon',
  'standard::is-hidden', 'standard::is-backup', 'time::modified', 'thumbnail::path', 'thumbnail::is-valid', 'xattr::luft.look',
].join(',');
const BATCH = 100;
const SETTLE_MS = 120;
const LONGEST_WAIT_MS = 600;
const RELOAD_AFTER = 64;
const LOCKED_FILE = '.age';
const VAULT = '.vault';
const VAULT_UNLOCK = 'unlock.age';
const LOOK_GLYPHS: Record<string, string> = {
  'file-text': 'x-office-document-symbolic',
  download: 'go-down-symbolic',
  music: 'audio-x-generic-symbolic',
  image: 'image-x-generic-symbolic',
  video: 'video-x-generic-symbolic',
};

export function desktopFolder(): Gio.File {
  const path = GLib.get_user_special_dir(GLib.UserDirectory.DIRECTORY_DESKTOP);
  const home = GLib.get_home_dir();
  return Gio.File.new_for_path(path && path !== home ? path : GLib.build_filenamev([home, 'Desktop']));
}

function look(info: Gio.FileInfo): { glyph: string | null; tint: string | null } {
  const [glyph = '', tint = ''] = (info.get_attribute_string('xattr::luft.look') ?? '').split(':');
  return { glyph: LOOK_GLYPHS[glyph] ?? null, tint: tint || null };
}

function picture(info: Gio.FileInfo, file: Gio.File, type: string): Gio.File | null {
  const thumbnail = info.get_attribute_byte_string('thumbnail::path');
  if (thumbnail && info.get_attribute_boolean('thumbnail::is-valid')) return Gio.File.new_for_path(thumbnail);
  return decodesAsPicture(type) ? file : null;
}

function lockedSuffix(file: Gio.File, name: string, directory: boolean): string | null {
  if (!directory) return name.endsWith(LOCKED_FILE) ? LOCKED_FILE : null;
  return name.endsWith(VAULT) && file.get_child(VAULT_UNLOCK).query_exists(null) ? VAULT : null;
}

function entryOf(folder: Gio.File, info: Gio.FileInfo): Entry | null {
  if (info.get_is_hidden() || info.get_is_backup()) return null;
  const name = info.get_name();
  const file = folder.get_child(name);
  const directory = info.get_file_type() === Gio.FileType.DIRECTORY;
  const suffix = lockedSuffix(file, name, directory);
  const shownName = suffix ? info.get_display_name().slice(0, -suffix.length) : info.get_display_name();
  const type = suffix && !directory ? Gio.content_type_guess(shownName, null)[0] : info.get_content_type() ?? 'application/octet-stream';
  const { glyph, tint } = directory ? look(info) : { glyph: null, tint: null };
  const modified = info.get_modification_date_time()?.to_unix() ?? 0;
  const shown = suffix ? null : picture(info, file, type);
  const icon = suffix && !directory ? Gio.content_type_get_symbolic_icon(type) : info.get_symbolic_icon();
  return {
    id: fileId(name),
    span: ONE_CELL,
    section: 'files',
    name: shownName,
    file,
    icon: icon ?? new Gio.ThemedIcon({ name: 'text-x-generic-symbolic' }),
    tone: toneOf(type, directory),
    object: directory ? 'folder' : null,
    mark: glyph ? new Gio.ThemedIcon({ name: glyph }) : null,
    tint,
    contentType: type,
    modified,
    folder: directory,
    picture: shown,
    editable: true,
    lockedSuffix: suffix,
    storage: null,
    signature: [info.get_display_name(), type, modified, glyph, tint, shown?.get_path(), suffix].join('\n'),
  };
}

export class DesktopFolder {
  readonly folder = desktopFolder();
  private readonly entries = new Map<string, Entry>();
  private readonly pending = new Set<string>();
  private readonly cancellable = new Gio.Cancellable();
  private readonly monitor: Gio.FileMonitor;
  private settleTimer = 0;
  private firstPending = 0;
  private work: Promise<void>;
  loaded = false;

  constructor(private readonly changed: () => void) {
    if (!this.folder.query_exists(null)) this.folder.make_directory_with_parents(null);
    this.monitor = this.folder.monitor_directory(Gio.FileMonitorFlags.WATCH_MOVES, this.cancellable);
    this.monitor.connect('changed', (_monitor, file, other, event) => {
      if (event === Gio.FileMonitorEvent.CHANGES_DONE_HINT) return;
      this.queue(file.get_basename()!);
      if (other && other.get_parent()?.equal(this.folder)) this.queue(other.get_basename()!);
    });
    this.work = this.reload();
  }

  get all(): Entry[] {
    return [...this.entries.values()];
  }

  private queue(name: string): void {
    this.pending.add(name);
    const now = GLib.get_monotonic_time();
    this.firstPending ||= now;
    if (this.settleTimer) GLib.Source.remove(this.settleTimer);
    const waited = (now - this.firstPending) / 1000;
    this.settleTimer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, Math.max(0, Math.min(SETTLE_MS, LONGEST_WAIT_MS - waited)), () => {
      this.settleTimer = 0;
      this.firstPending = 0;
      this.flush();
      return GLib.SOURCE_REMOVE;
    });
  }

  private flush(): void {
    const names = [...this.pending];
    this.pending.clear();
    this.work = this.work.then(() => names.length > RELOAD_AFTER ? this.reload() : this.refreshAll(names)).catch(logError);
  }

  private async refreshAll(names: string[]): Promise<void> {
    await Promise.all(names.map(name => this.refresh(name)));
    this.changed();
  }

  private async refresh(name: string): Promise<void> {
    try {
      const info = await this.folder.get_child(name).query_info_async(ATTRIBUTES, Gio.FileQueryInfoFlags.NONE, GLib.PRIORITY_DEFAULT, this.cancellable);
      const entry = entryOf(this.folder, info);
      if (entry) this.entries.set(name, entry);
      else this.entries.delete(name);
    } catch (error) {
      if ((error as GLib.Error).matches(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED)) return;
      this.entries.delete(name);
    }
  }

  private async reload(): Promise<void> {
    try {
      const listing = await this.folder.enumerate_children_async(ATTRIBUTES, Gio.FileQueryInfoFlags.NONE, GLib.PRIORITY_DEFAULT, this.cancellable);
      const fresh = new Map<string, Entry>();
      for (let infos = await listing.next_files_async(BATCH, GLib.PRIORITY_DEFAULT, this.cancellable); infos.length;
        infos = await listing.next_files_async(BATCH, GLib.PRIORITY_DEFAULT, this.cancellable)) {
        for (const info of infos) {
          const entry = entryOf(this.folder, info);
          if (entry) fresh.set(info.get_name(), entry);
        }
      }
      this.entries.clear();
      for (const [name, entry] of fresh) this.entries.set(name, entry);
      this.loaded = true;
      this.changed();
    } catch (error) {
      if (!(error as GLib.Error).matches(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED)) throw error;
    }
  }

  destroy(): void {
    this.cancellable.cancel();
    if (this.settleTimer) GLib.Source.remove(this.settleTimer);
    this.monitor.cancel();
  }
}
