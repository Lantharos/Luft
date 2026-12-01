import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import { t } from '../../../shared/i18n/index.js';

declare module 'gi://Gio?version=2.0' {
  export namespace Gio {
    interface File {
      copy_async(destination: File, flags: FileCopyFlags, ioPriority: number, cancellable: Cancellable | null, progress: null): Promise<boolean>;
    }
  }
}

Gio._promisify(Gio.File.prototype, 'copy_async');
Gio._promisify(Gio.File.prototype, 'move_async');
Gio._promisify(Gio.File.prototype, 'trash_async');
Gio._promisify(Gio.File.prototype, 'delete_async');
Gio._promisify(Gio.File.prototype, 'set_display_name_async');
Gio._promisify(Gio.File.prototype, 'make_directory_async');
Gio._promisify(Gio.File.prototype, 'make_symbolic_link_async');
Gio._promisify(Gio.File.prototype, 'query_info_async');
Gio._promisify(Gio.File.prototype, 'enumerate_children_async');
Gio._promisify(Gio.FileEnumerator.prototype, 'next_files_async');

export type Transfer = 'move' | 'copy' | 'link';

const PRIORITY = GLib.PRIORITY_DEFAULT;
const NO_FOLLOW = Gio.FileQueryInfoFlags.NOFOLLOW_SYMLINKS;
const COPY_FLAGS = Gio.FileCopyFlags.NOFOLLOW_SYMLINKS | Gio.FileCopyFlags.ALL_METADATA;
const BATCH = 64;

function split(name: string, folder: boolean): [string, string] {
  const dot = folder ? -1 : name.lastIndexOf('.');
  return dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ''];
}

async function exists(file: Gio.File): Promise<boolean> {
  try {
    await file.query_info_async('standard::type', NO_FOLLOW, PRIORITY, null);
    return true;
  } catch (error) {
    if ((error as GLib.Error).matches(Gio.IOErrorEnum, Gio.IOErrorEnum.NOT_FOUND)) return false;
    throw error;
  }
}

export async function freeChild(folder: Gio.File, name: string, directory = false): Promise<Gio.File> {
  const [stem, extension] = split(name, directory);
  let candidate = folder.get_child(name);
  for (let number = 2; await exists(candidate); number++) candidate = folder.get_child(t('desktop-icons-numbered-name', { name: stem, number }) + extension);
  return candidate;
}

const isDirectory = async (file: Gio.File) =>
  (await file.query_info_async('standard::type', NO_FOLLOW, PRIORITY, null)).get_file_type() === Gio.FileType.DIRECTORY;

async function children(folder: Gio.File): Promise<Gio.File[]> {
  const listing = await folder.enumerate_children_async('standard::name', NO_FOLLOW, PRIORITY, null);
  const found: Gio.File[] = [];
  for (let infos = await listing.next_files_async(BATCH, PRIORITY, null); infos.length; infos = await listing.next_files_async(BATCH, PRIORITY, null))
    found.push(...infos.map(info => folder.get_child(info.get_name())));
  return found;
}

async function copyTree(source: Gio.File, destination: Gio.File): Promise<void> {
  if (!await isDirectory(source)) {
    await source.copy_async(destination, COPY_FLAGS, PRIORITY, null, null);
    return;
  }
  await destination.make_directory_async(PRIORITY, null);
  for (const child of await children(source)) await copyTree(child, destination.get_child(child.get_basename()!));
}

async function deleteTree(file: Gio.File): Promise<void> {
  if (await isDirectory(file)) for (const child of await children(file)) await deleteTree(child);
  await file.delete_async(PRIORITY, null);
}

async function moveOne(source: Gio.File, destination: Gio.File): Promise<void> {
  try {
    await source.move_async(destination, Gio.FileCopyFlags.NOFOLLOW_SYMLINKS, PRIORITY, null, null);
  } catch (error) {
    if (!(error as GLib.Error).matches(Gio.IOErrorEnum, Gio.IOErrorEnum.WOULD_RECURSE)) throw error;
    await copyTree(source, destination);
    await deleteTree(source);
  }
}

async function filesystem(file: Gio.File): Promise<string> {
  return (await file.query_info_async('id::filesystem', Gio.FileQueryInfoFlags.NONE, PRIORITY, null)).get_attribute_string('id::filesystem') ?? '';
}

export async function naturalTransfer(sources: Gio.File[], folder: Gio.File): Promise<Transfer> {
  const target = await filesystem(folder);
  const origins = await Promise.all(sources.map(filesystem));
  return origins.every(origin => origin === target) ? 'move' : 'copy';
}

export async function transfer(sources: Gio.File[], folder: Gio.File, how: Transfer): Promise<Gio.File[]> {
  const placed: Gio.File[] = [];
  for (const source of sources) {
    if (folder.equal(source) || folder.has_prefix(source)) continue;
    if (how !== 'copy' && source.get_parent()?.equal(folder)) continue;
    const destination = await freeChild(folder, source.get_basename()!, await isDirectory(source));
    if (how === 'move') await moveOne(source, destination);
    else if (how === 'link') await destination.make_symbolic_link_async(source.get_path()!, PRIORITY, null);
    else await copyTree(source, destination);
    placed.push(destination);
  }
  return placed;
}

export async function dropIn(sources: Gio.File[], folder: Gio.File): Promise<Gio.File[]> {
  const kinds = await Promise.all(sources.map(isDirectory));
  const folders = sources.filter((_, index) => kinds[index]);
  const files = sources.filter((_, index) => !kinds[index]);
  return [...await transfer(folders, folder, 'link'), ...await transfer(files, folder, await naturalTransfer(files, folder))];
}

export async function duplicate(sources: Gio.File[]): Promise<void> {
  for (const source of sources) {
    const directory = await isDirectory(source);
    const [stem, extension] = split(source.get_basename()!, directory);
    await copyTree(source, await freeChild(source.get_parent()!, t('desktop-icons-copy-name', { name: stem }) + extension, directory));
  }
}

export async function moveToTrash(files: Gio.File[]): Promise<void> {
  await Promise.all(files.map(file => file.trash_async(PRIORITY, null)));
}

export async function rename(file: Gio.File, name: string): Promise<Gio.File> {
  return file.set_display_name_async(name, PRIORITY, null);
}

export async function newFolder(folder: Gio.File): Promise<Gio.File> {
  const created = await freeChild(folder, t('desktop-icons-new-folder-name'), true);
  await created.make_directory_async(PRIORITY, null);
  return created;
}

export async function emptyTrash(trash: Gio.File): Promise<void> {
  await Promise.all((await children(trash)).map(item => item.delete_async(PRIORITY, null)));
}
