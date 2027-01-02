import { byTrack, common, songFrom, titleOf, type Song } from "../music/queue.ts";
import { basename, parent } from "../shell/kinds.ts";
import { lasting, matches } from "./section.ts";
import { shelf } from "./shelf.ts";

/** Songs that belong together: an album, or what's in a folder without one. */
export interface Record {
  key: string;
  name: string;
  artist: string | null | undefined;
  art: string | null;
  songs: Song[];
}

export const songs = shelf("music", ({ songs }) => songs?.map(songFrom), byTrack);

const collator = new Intl.Collator();
const records = lasting(() => {
  const all = new Map<string, Song[]>();
  for (const song of songs.items()) {
    const folder = parent(song.path);
    const key = song.album ? `${song.album}\n${song.albumArtist ?? folder}` : folder;
    const together = all.get(key);
    if (together) together.push(song);
    else all.set(key, [song]);
  }
  return [...all]
    .map(
      ([key, songs]): Record => ({
        key,
        name: songs[0]!.album ?? basename(parent(songs[0]!.path)),
        artist: common(songs).artist,
        art: songs.find(({ art }) => art)?.art ?? null,
        songs,
      }),
    )
    .sort((a, b) => collator.compare(a.name, b.name));
});

/** The albums someone searches for, or all of them. */
export const foundRecords = lasting(() =>
  records().filter(({ name, songs }) => matches(name, ...songs.flatMap((song) => [titleOf(song), song.artist]))),
);
