import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import { removeTree } from '../../../extensions/api/v1/core/files.js';
import type { CursorTheme } from '../../../shared/display/xcursor.js';

const RESERVED = ['hicolor', 'locolor', 'default', 'adwaita', 'adwaitalegacy', 'highcontrast', 'gnome', 'breeze'];
const CURSOR_FOLDERS = ['cursors', 'cursors_scalable'];

const userIcons = () => Gio.File.new_for_path(GLib.build_filenamev([GLib.get_user_data_dir(), 'icons']));

function listsIconFolders(folder: Gio.File): boolean {
  const index = new GLib.KeyFile();
  try {
    index.load_from_file(folder.get_child('index.theme').get_path()!, GLib.KeyFileFlags.NONE);
    return index.get_string('Icon Theme', 'Directories').trim() !== '';
  } catch {
    return false;
  }
}

function onlyCursors(folder: Gio.File): boolean {
  for (const info of folder.enumerate_children('standard::name,standard::type', Gio.FileQueryInfoFlags.NOFOLLOW_SYMLINKS, null)) {
    if (info.get_file_type() === Gio.FileType.DIRECTORY && !CURSOR_FOLDERS.includes(info.get_name())) return false;
  }
  return !listsIconFolders(folder);
}

/** Whether a cursor theme is one the person added, holding nothing but cursors, so removing it takes nothing else away. */
export function removable(theme: CursorTheme): boolean {
  const folder = theme.cursors.get_parent()!;
  return folder.get_parent()!.equal(userIcons()) && !RESERVED.includes(theme.id.toLowerCase()) && onlyCursors(folder);
}

export function removeCursorTheme(theme: CursorTheme): void {
  removeTree(theme.cursors.get_parent()!);
}
