import Gio from 'gi://Gio';
import type GLib from 'gi://GLib';
import St from 'gi://St';

const COPIED_FILES = 'x-special/gnome-copied-files';
const URI_LIST = 'text/uri-list';
const CLIPBOARD = St.ClipboardType.CLIPBOARD;

export interface Offered { files: Gio.File[]; cut: boolean; }

const clipboard = () => St.Clipboard.get_default();

export function offerFiles(files: readonly Gio.File[], cut: boolean): void {
  clipboard().set_files(CLIPBOARD, files.map(file => file.get_path()!), cut);
}

export const offersFiles = (): boolean => clipboard().get_mimetypes(CLIPBOARD).some(type => type === COPIED_FILES || type === URI_LIST);

function read(type: string): Promise<string | null> {
  return new Promise(resolve => clipboard().get_content(CLIPBOARD, type, (_clipboard, bytes: GLib.Bytes | null) => {
    const data = bytes?.get_data();
    resolve(data?.length ? new TextDecoder().decode(data) : null);
  }));
}

const filesOf = (uris: string[]) => uris.map(uri => uri.trim()).filter(uri => uri && !uri.startsWith('#')).map(uri => Gio.File.new_for_uri(uri));

export async function offeredFiles(): Promise<Offered | null> {
  const copied = await read(COPIED_FILES);
  if (copied) {
    const [operation, ...uris] = copied.split('\n');
    return { files: filesOf(uris), cut: operation === 'cut' };
  }
  const list = await read(URI_LIST);
  return list ? { files: filesOf(list.split('\n')), cut: false } : null;
}
