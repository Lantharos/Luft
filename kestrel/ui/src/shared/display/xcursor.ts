import Cogl from 'gi://Cogl';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

const MAGIC = 0x72756358;
const IMAGE = 0xfffd0002;
const ARROW = ['default', 'left_ptr', 'arrow', 'top_left_arrow'];

export interface CursorTheme {
  readonly id: string;
  readonly name: string;
  readonly cursors: Gio.File;
}

export interface CursorImage {
  readonly content: St.ImageContent;
  readonly width: number;
  readonly height: number;
}

const iconFolders = () => [GLib.build_filenamev([GLib.get_home_dir(), '.icons']), GLib.build_filenamev([GLib.get_user_data_dir(), 'icons']),
  ...GLib.get_system_data_dirs().map(folder => GLib.build_filenamev([folder, 'icons']))];

function nameOf(theme: Gio.File): string {
  const index = new GLib.KeyFile();
  try {
    index.load_from_file(theme.get_child('index.theme').get_path()!, GLib.KeyFileFlags.NONE);
    return index.get_locale_string('Icon Theme', 'Name', null);
  } catch {
    return theme.get_basename()!;
  }
}

/** Every cursor theme installed, the person's own first, each once. */
export function cursorThemes(): CursorTheme[] {
  const themes = new Map<string, CursorTheme>();
  for (const folder of iconFolders()) {
    const directory = Gio.File.new_for_path(folder);
    if (directory.query_file_type(Gio.FileQueryInfoFlags.NONE, null) !== Gio.FileType.DIRECTORY) continue;
    for (const info of directory.enumerate_children('standard::name', Gio.FileQueryInfoFlags.NONE, null)) {
      const id = info.get_name();
      const cursors = directory.get_child(id).get_child('cursors');
      if (themes.has(id) || cursors.query_file_type(Gio.FileQueryInfoFlags.NONE, null) !== Gio.FileType.DIRECTORY) continue;
      themes.set(id, { id, name: nameOf(directory.get_child(id)), cursors });
    }
  }
  return [...themes.values()].sort((a, b) => a.name.localeCompare(b.name));
}

function closestImage(bytes: Uint8Array, size: number): CursorImage | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.byteLength < 16 || view.getUint32(0, true) !== MAGIC) return null;
  const entries = view.getUint32(12, true);
  let best: number | null = null;
  let bestSize = 0;
  for (let entry = 0; entry < entries; entry++) {
    const at = 16 + entry * 12;
    if (at + 12 > bytes.byteLength || view.getUint32(at, true) !== IMAGE) continue;
    const nominal = view.getUint32(at + 4, true);
    if (best === null || Math.abs(nominal - size) < Math.abs(bestSize - size)) [best, bestSize] = [view.getUint32(at + 8, true), nominal];
  }
  if (best === null || best + 36 > bytes.byteLength) return null;
  const width = view.getUint32(best + 16, true);
  const height = view.getUint32(best + 20, true);
  const pixels = bytes.subarray(best + 36, best + 36 + width * height * 4);
  if (pixels.byteLength !== width * height * 4) return null;
  const content = St.ImageContent.new_with_preferred_size(width, height) as St.ImageContent;
  content.set_data(global.stage.context.get_backend().get_cogl_context(), pixels, Cogl.PixelFormat.BGRA_8888_PRE, width, height, width * 4);
  return { content, width, height };
}

/** The theme's arrow at the nominal size closest to `size`. */
export async function arrowOf(theme: CursorTheme, size: number): Promise<CursorImage | null> {
  for (const name of ARROW) {
    const file = theme.cursors.get_child(name);
    if (file.query_file_type(Gio.FileQueryInfoFlags.NONE, null) === Gio.FileType.UNKNOWN) continue;
    const [contents] = await file.load_contents_async(null);
    return closestImage(contents, size);
  }
  return null;
}
