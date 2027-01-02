import type { Item, Tags } from "../commands.ts";
import { basename, parent, stem } from "../shell/kinds.ts";

/** A song, with the name of its file. */
export interface Song extends Tags {
  name: string;
}

export const songFrom = (tags: Tags): Song => ({ ...tags, name: stem(basename(tags.path)) });
export const titleOf = (song: Song) => song.title ?? song.name;
export const artistOf = (song: Song) => song.artist ?? song.albumArtist;
/** What the window opens a song as. */
export const itemOf = ({ path }: Song): Item => ({ path, name: basename(path), kind: "audio", modified: 0, size: 0 });

const collator = new Intl.Collator(undefined, { numeric: true });
/** The order of an album, which the songs say themselves. */
export const byTrack = (a: Song, b: Song) =>
  collator.compare(a.album ?? "", b.album ?? "") ||
  (a.disc ?? 1) - (b.disc ?? 1) ||
  (a.track ?? Infinity) - (b.track ?? Infinity) ||
  collator.compare(a.name, b.name);

/** Songs in the order of their albums, if most of them know their place there. */
export const albumOrder = (songs: Song[]) =>
  songs.filter(({ track }) => track !== null).length < songs.length / 2 ? songs : songs.toSorted(byTrack);

/** The places from 0 to `count` in any order, with one of them first. */
export function shuffled(count: number, first: number) {
  const order = Array.from({ length: count }, (_, index) => index).filter((index) => index !== first);
  for (let index = order.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1));
    [order[index], order[other]] = [order[other]!, order[index]!];
  }
  return first >= 0 ? [first, ...order] : order;
}

const only = <T>(values: T[]) => (new Set(values).size === 1 ? values[0]! : undefined);

/** What songs have in common. */
export const common = (songs: readonly Song[]) => ({
  album: only(songs.map(({ album }) => album)),
  artist: only(songs.map((song) => song.albumArtist ?? song.artist)),
  folder: only(songs.map(({ path }) => basename(parent(path)))),
});
