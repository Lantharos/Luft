import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import { readText } from '../../appearance/files.js';
import { getLoginManager } from '../../session/actions/loginManager.js';

Gio._promisify(Gio.File.prototype, 'enumerate_children_async');
Gio._promisify(Gio.FileEnumerator.prototype, 'next_files_async');

type Focus = [number, number];

const PICTURES = ['jpg', 'jpeg', 'png', 'webp', 'jxl', 'avif'];
const VIDEOS = ['mp4', 'webm', 'mkv', 'mov'];
const CENTER: Focus = [0.5, 0.5];
const BATCH = 64;
const MODES = [
  { picture: 'picture-uri', live: 'live-wallpaper', focus: 'wallpaper-focus' },
  { picture: 'picture-uri-dark', live: 'live-wallpaper-dark', focus: 'wallpaper-focus-dark' },
];

const extensionOf = (name: string) => name.slice(name.lastIndexOf('.') + 1).toLowerCase();
const now = () => Math.floor(GLib.get_real_time() / GLib.USEC_PER_SEC);

async function wallpapersIn(folder: Gio.File, cancellable: Gio.Cancellable): Promise<Gio.File[]> {
  const found: Gio.File[] = [];
  const listing = await folder.enumerate_children_async('standard::name,standard::type,standard::is-hidden', Gio.FileQueryInfoFlags.NONE, GLib.PRIORITY_LOW, cancellable);
  for (let infos = await listing.next_files_async(BATCH, GLib.PRIORITY_LOW, cancellable); infos.length;
    infos = await listing.next_files_async(BATCH, GLib.PRIORITY_LOW, cancellable)) {
    for (const info of infos) {
      const extension = extensionOf(info.get_name());
      if (info.get_file_type() === Gio.FileType.REGULAR && !info.get_is_hidden() && (PICTURES.includes(extension) || VIDEOS.includes(extension)))
        found.push(folder.get_child(info.get_name()));
    }
  }
  return found;
}

const isFocus = (focus: unknown): focus is Focus =>
  Array.isArray(focus) && focus.length === 2 && focus.every(axis => typeof axis === 'number' && axis >= 0 && axis <= 1);

function focusIn(text: string): Focus | null {
  try {
    const { focus } = JSON.parse(text) as { focus?: unknown };
    return isFocus(focus) ? focus : null;
  } catch {
    return null;
  }
}

async function focusBesides(wallpaper: Gio.File): Promise<Focus | null> {
  const name = wallpaper.get_basename()!;
  const text = await readText(wallpaper.get_parent()!.get_child(`${name.slice(0, name.lastIndexOf('.'))}.json`));
  return text === null ? null : focusIn(text);
}

export class WallpaperShuffle {
  private readonly settings = new Gio.Settings({ schema_id: 'com.lantharos.kestrel' });
  private readonly background = new Gio.Settings({ schema_id: 'org.gnome.desktop.background' });
  private readonly cancellable = new Gio.Cancellable();
  private readonly signals: number[];
  private readonly sleepSignal: number;
  private timeout = 0;
  private folderSince = 0;

  constructor() {
    this.signals = [
      this.settings.connect('changed::wallpaper-shuffle', () => {
        this.folderSince = now();
        this.schedule();
      }),
      ...['wallpaper-shuffle-every', 'wallpaper-shuffled'].map(key => this.settings.connect(`changed::${key}`, () => this.schedule())),
    ];
    this.sleepSignal = getLoginManager().connect('prepare-for-sleep', (_manager, aboutToSuspend) => {
      if (!aboutToSuspend) this.schedule();
    });
    this.schedule();
  }

  private get folder(): string {
    return this.settings.get_string('wallpaper-shuffle');
  }

  private schedule(): void {
    if (this.timeout) GLib.source_remove(this.timeout);
    this.timeout = 0;
    if (!this.folder) return;
    const shuffled = this.settings.get_int64('wallpaper-shuffled');
    const asked = shuffled === 0 && this.settings.get_user_value('wallpaper-shuffled') !== null;
    const due = asked ? 0 : Math.max(shuffled, this.folderSince) + this.settings.get_uint('wallpaper-shuffle-every') * 60;
    this.timeout = GLib.timeout_add_seconds(GLib.PRIORITY_LOW, Math.max(0, due - now()), () => {
      this.timeout = 0;
      void this.shuffle(this.folder);
      return GLib.SOURCE_REMOVE;
    });
  }

  private async shuffle(folder: string): Promise<void> {
    const current = this.settings.get_string('live-wallpaper') || this.background.get_string('picture-uri');
    const candidates = (await this.listed(folder)).filter(file => file.get_uri() !== current);
    if (this.cancellable.is_cancelled() || folder !== this.folder) return;
    try {
      if (candidates.length) await this.show(candidates[Math.floor(Math.random() * candidates.length)]);
    } finally {
      this.settings.set_int64('wallpaper-shuffled', now());
    }
  }

  private async listed(folder: string): Promise<Gio.File[]> {
    try {
      return await wallpapersIn(Gio.File.new_for_path(folder), this.cancellable);
    } catch (error) {
      if (error instanceof GLib.Error && error.matches(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED)) return [];
      console.warn(`Could not shuffle wallpapers from ${folder}: ${error}`);
      return [];
    }
  }

  private async show(wallpaper: Gio.File): Promise<void> {
    const uri = wallpaper.get_uri();
    const chosen = this.settings.get_value('wallpaper-focus-chosen').recursiveUnpack<Record<string, Focus>>()[uri];
    const focus = chosen ?? (await focusBesides(wallpaper)) ?? CENTER;
    const live = VIDEOS.includes(extensionOf(wallpaper.get_basename()!));
    this.settings.delay();
    this.background.delay();
    for (const mode of MODES) {
      this.settings.set_value(mode.focus, new GLib.Variant('(dd)', focus));
      if (live) this.settings.set_string(mode.live, uri);
      else this.background.set_string(mode.picture, uri);
    }
    this.background.apply();
    this.settings.apply();
  }

  destroy(): void {
    this.cancellable.cancel();
    if (this.timeout) GLib.source_remove(this.timeout);
    for (const id of this.signals) this.settings.disconnect(id);
    getLoginManager().disconnect(this.sleepSignal);
  }
}
