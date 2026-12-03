import Clutter from 'gi://Clutter';
import type Gio from 'gi://Gio';
import St from 'gi://St';

import { createThumbnail } from '../../../shared/display/thumbnail.js';
import type { Entry } from '../sources/entry.js';
import { desktopObject } from './objects.js';
import { documentPage } from './page.js';

const DECODING_AT_ONCE = 2;
const PICTURE_RADIUS = 6;
const LOCK_SHARE = 0.34;
const LOCK_GLYPH = 0.62;
const LOCK_ICON = 'system-lock-screen-symbolic';

type Job = () => Promise<void>;
const waiting: Job[] = [];
const idle: (() => void)[] = [];
let running = 0;

/** Settles once every picture asked for so far is decoded. */
export function decoded(): Promise<void> {
  return running || waiting.length ? new Promise(resolve => idle.push(resolve)) : Promise.resolve();
}

function next(): void {
  if (!running && !waiting.length) for (const resolve of idle.splice(0)) resolve();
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

function lockMark(size: number): St.Icon {
  const mark = Math.round(size * LOCK_SHARE);
  return new St.Icon({
    style_class: 'kestrel-desktop-lock', icon_name: LOCK_ICON, icon_size: Math.round(mark * LOCK_GLYPH),
    width: mark, height: mark, x: size - mark, y: size - mark,
  });
}

export function artwork(entry: Entry, size: number): St.Widget {
  const art = new St.Bin({ style_class: `kestrel-desktop-art kestrel-desktop-${entry.tone}`, width: size, height: size, x_align: Clutter.ActorAlign.CENTER });
  art.set_child(entry.object ? desktopObject(entry.object, size, entry.tint, entry.mark) : documentPage(entry.icon, size));
  if (entry.picture) {
    let alive = true;
    art.connect('destroy', () => { alive = false; });
    decode(entry.picture, size, picture => art.set_child(picture), () => alive);
  }
  if (entry.lockedSuffix === null) return art;
  const locked = new St.Widget({ width: size, height: size, x_align: Clutter.ActorAlign.CENTER });
  locked.add_child(art);
  locked.add_child(lockMark(size));
  return locked;
}
