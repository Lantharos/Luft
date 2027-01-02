import { createEffect, createMemo, untrack } from "@lantharos/adler";
import { notify, t } from "@lantharos/kontur";
import { groupOf } from "../shell/kinds.ts";
import { open, siblings, view } from "../shell/viewer.ts";
import { loudness } from "../playback/volume.tsx";
import { announce, enqueue, jumpTo, length, playFiles, playing, playSongs, queue, song } from "./player.ts";
import { itemOf, type Song } from "./queue.ts";

const items = createMemo(() => queue().map(itemOf));

/** Shows the song that plays. */
export const showSong = () => view(itemOf(untrack(song)!), items);

/** Opens an album, which goes on if it's the one that plays. */
export function openAlbum(songs: readonly Song[]) {
  if (!songs.some(({ path }) => path === untrack(song)?.path)) playSongs(songs, songs[0]!.path);
  showSong();
}

/** Puts opened songs after the others while there's music, and says whether it did. */
export async function addSongs(paths: string[]): Promise<boolean> {
  if (!untrack(playing) || untrack(open)?.kind !== "audio") return false;
  const count = await enqueue(paths);
  if (count) notify(t("magpie-music-queued", { count }));
  return count > 0;
}

/** Plays the song that's opened, and shows the one that plays. */
export function followSongs() {
  createEffect(() => {
    const item = open();
    if (!item || groupOf(item.kind) !== "audio" || item.path === untrack(song)?.path) return;
    untrack(() => jumpTo(item.path) || void playFiles(siblings().map(({ path }) => path), item.path));
  });
  createEffect(() => {
    queue();
    if (song() && untrack(open)?.kind === "audio") showSong();
  });
  createEffect(() => {
    playing();
    length();
    loudness();
    announce();
  });
}
