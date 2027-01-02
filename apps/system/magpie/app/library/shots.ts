import { createEffect, createSignal } from "@lantharos/adler";
import { filmLengths, type Shot } from "../commands.ts";
import { basename, parent } from "../shell/kinds.ts";
import { lasting, matches } from "./section.ts";
import { shelf } from "./shelf.ts";

/** A folder of photos, with the latest ones first. */
export interface Album {
  path: string;
  name: string;
  shots: Shot[];
}

const latest = (a: Shot, b: Shot) => b.at - a.at;

export const pictures = shelf("pictures", ({ shots }) => shots, latest);
export const films = shelf("videos", ({ shots }) => shots, latest);

const found = (items: () => readonly Shot[]) =>
  lasting(() => items().filter(({ name, path }) => matches(name, basename(parent(path)))));

/** The pictures someone searches for, or all of them. */
export const foundPictures = found(pictures.items);
export const foundFilms = found(films.items);

/** The folders that hold pictures themselves, the one with the latest first. */
export const albums = lasting(() => {
  const all = new Map<string, Album>();
  for (const shot of pictures.items()) {
    const path = parent(shot.path);
    const album = all.get(path);
    if (album) album.shots.push(shot);
    else all.set(path, { path, name: basename(path), shots: [shot] });
  }
  return all;
});

/** How long the videos are, in seconds, as far as that's known. */
export const lengths = lasting(() => {
  const [known, learn] = createSignal<ReadonlyMap<string, number>>(new Map());
  const asked = new Set<string>();
  createEffect(() => {
    if (!films.complete()) return;
    const fresh = films.items().filter(({ path, modified }) => !asked.has(`${path}\n${modified}`));
    for (const { path, modified } of fresh) asked.add(`${path}\n${modified}`);
    if (fresh.length) void filmLengths(fresh, (found) => learn((known) => new Map([...known, ...found])));
  });
  return known;
});
export const lengthOf = (path: string) => lengths()().get(path);

/** How wide a picture is for its height, for the ones the library knows. */
export const shapes = lasting(() => new Map(pictures.items().map(({ path, shape }) => [path, shape])));
