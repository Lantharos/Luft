import Clutter from 'gi://Clutter';
import type Gio from 'gi://Gio';
import St from 'gi://St';

import { createThumbnail } from '../../../shared/display/thumbnail.js';
import type { Entry } from '../sources/entry.js';

const DECODING_AT_ONCE = 2;
const GLYPH_SHARE = 0.5;
const PICTURE_RADIUS = 10;

type Job = () => Promise<void>;
const waiting: Job[] = [];
let running = 0;

function next(): void {
  while (running < DECODING_AT_ONCE && waiting.length) {
    const job = waiting.shift()!;
    running++;
    void job().finally(() => {
      running--;
      next();
    });
  }
}

function decode(file: Gio.File, size: number, shown: (picture: Clutter.Actor) => void, alive: () => boolean): void {
  waiting.push(async () => {
    if (!alive()) return;
    const thumbnail = await createThumbnail(file, { width: size, height: size, radius: PICTURE_RADIUS });
    if (!thumbnail || !alive()) return;
    shown(new Clutter.Actor({
      content: thumbnail.content, width: thumbnail.width, height: thumbnail.height, x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.END,
    }));
  });
  next();
}

export function artwork(entry: Entry, size: number): St.Bin {
  const tiled = entry.tone !== 'folder' && entry.tone !== 'place';
  const art = new St.Bin({ style_class: `kestrel-desktop-art kestrel-desktop-${entry.tone}`, width: size, height: size, x_align: Clutter.ActorAlign.CENTER });
  if (tiled) art.add_style_class_name('kestrel-desktop-tile');
  const glyph = new St.Icon({ style_class: 'kestrel-desktop-glyph', gicon: entry.icon, icon_size: Math.round(tiled ? size * GLYPH_SHARE : size) });
  if (entry.tint) glyph.add_style_class_name(`kestrel-desktop-look-${entry.tint}`);
  art.set_child(glyph);
  if (entry.picture) {
    let alive = true;
    art.connect('destroy', () => { alive = false; });
    decode(entry.picture, size, picture => {
      art.remove_style_class_name('kestrel-desktop-tile');
      art.set_child(picture);
    }, () => alive);
  }
  return art;
}
