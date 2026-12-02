import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import type { LockLook } from './look.js';

Gio._promisify(Gio.File.prototype, 'enumerate_children_async');
Gio._promisify(Gio.FileEnumerator.prototype, 'next_files_async');

const LISTED_AT_ONCE = 64;
export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/heif', 'image/jxl'];

export const isFolder = (uri: string): boolean => uri.endsWith('/');

export const folderUri = (folder: Gio.File): string => `${folder.get_uri().replace(/\/$/, '')}/`;

export function pictureFile({ picture, shown }: LockLook): Gio.File | null {
  if (!picture) return null;
  if (!isFolder(picture)) return Gio.File.new_for_uri(picture);
  return shown ? Gio.File.new_for_uri(shown) : null;
}

async function photosIn(directory: Gio.File, cancellable: Gio.Cancellable | null): Promise<Gio.FileInfo[]> {
  const children = await directory.enumerate_children_async('standard::name,standard::content-type,time::modified', Gio.FileQueryInfoFlags.NONE, GLib.PRIORITY_LOW, cancellable);
  const photos: Gio.FileInfo[] = [];
  for (let batch = await children.next_files_async(LISTED_AT_ONCE, GLib.PRIORITY_LOW, cancellable); batch.length; batch = await children.next_files_async(LISTED_AT_ONCE, GLib.PRIORITY_LOW, cancellable))
    photos.push(...batch.filter(info => PHOTO_TYPES.includes(info.get_content_type() ?? '')));
  return photos;
}

export async function folderPhotos(folder: string, cancellable: Gio.Cancellable | null = null): Promise<string[]> {
  const directory = Gio.File.new_for_uri(folder);
  const names = (await photosIn(directory, cancellable)).map(info => info.get_name());
  return names.sort((first, second) => first.localeCompare(second)).map(name => directory.get_child(name).get_uri());
}

export async function recentPhotos(count: number, cancellable: Gio.Cancellable): Promise<string[]> {
  const pictures = GLib.get_user_special_dir(GLib.UserDirectory.DIRECTORY_PICTURES);
  if (!pictures || !GLib.file_test(pictures, GLib.FileTest.IS_DIR)) return [];
  const directory = Gio.File.new_for_path(pictures);
  const photos = await photosIn(directory, cancellable);
  const modified = (info: Gio.FileInfo) => info.get_modification_date_time()?.to_unix() ?? 0;
  return photos.sort((first, second) => modified(second) - modified(first)).slice(0, count).map(info => directory.get_child(info.get_name()).get_uri());
}

export async function nextPhoto(folder: string, shown: string): Promise<string> {
  const photos = await folderPhotos(folder);
  if (!photos.length) return '';
  return photos[(photos.indexOf(shown) + 1) % photos.length];
}

export async function showNextPhoto(settings: Gio.Settings): Promise<void> {
  const folder = settings.get_string('lock-screen-picture');
  if (!isFolder(folder)) return;
  settings.set_string('lock-screen-picture-shown', await nextPhoto(folder, settings.get_string('lock-screen-picture-shown')));
}
