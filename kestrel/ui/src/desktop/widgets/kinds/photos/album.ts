import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import type { WidgetOptions } from '../../core/types.js';

Gio._promisify(Gio.File.prototype, 'enumerate_children_async');
Gio._promisify(Gio.FileEnumerator.prototype, 'next_files_async');

const IMAGE = /\.(jpe?g|png|webp|heic|heif|avif|jxl|gif|tiff?)$/i;
const LISTED_AT_ONCE = 100;
const MOST_PHOTOS = 5000;

export const picturesFolder = () => GLib.get_user_special_dir(GLib.UserDirectory.DIRECTORY_PICTURES) ?? GLib.get_home_dir();

export interface PhotoChoice {
  source: 'folder' | 'photo';
  folder: string;
  photo: string;
  every: string;
}

export const choiceOf = (options: WidgetOptions) => options as unknown as PhotoChoice;

export async function photosIn(folder: string): Promise<string[]> {
  const directory = Gio.File.new_for_path(folder);
  const found: string[] = [];
  try {
    const listing = await directory.enumerate_children_async('standard::name,standard::type', Gio.FileQueryInfoFlags.NONE, GLib.PRIORITY_LOW, null);
    for (let batch = await listing.next_files_async(LISTED_AT_ONCE, GLib.PRIORITY_LOW, null); batch.length && found.length < MOST_PHOTOS;
      batch = await listing.next_files_async(LISTED_AT_ONCE, GLib.PRIORITY_LOW, null)) {
      for (const info of batch)
        if (info.get_file_type() === Gio.FileType.REGULAR && IMAGE.test(info.get_name())) found.push(GLib.build_filenamev([folder, info.get_name()]));
    }
    listing.close(null);
  } catch (error) {
    if (!(error instanceof GLib.Error)) throw error;
  }
  return found.sort();
}

/** Takes photos from a folder in a shuffled order that only repeats once every photo was shown. */
export class Shuffle {
  private order: string[] = [];

  constructor(private photos: string[]) {}

  replace(photos: string[]): void {
    this.photos = photos;
    this.order = this.order.filter(photo => photos.includes(photo));
  }

  next(): string | null {
    if (!this.photos.length) return null;
    if (!this.order.length) {
      this.order = [...this.photos];
      for (let index = this.order.length - 1; index > 0; index--) {
        const other = Math.floor(Math.random() * (index + 1));
        [this.order[index], this.order[other]] = [this.order[other], this.order[index]];
      }
    }
    return this.order.pop()!;
  }
}
