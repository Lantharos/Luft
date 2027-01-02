import { batch, createMemo, createSignal, untrack } from "@lantharos/adler";
import { notify, t } from "@lantharos/kontur";
import { queueSong, readTags, type Repeat } from "../commands.ts";
import { createDeck } from "../playback/deck.ts";
import { claim, nextTrack, report, type Owner } from "../playback/media.ts";
import { loudness, setLevel } from "../playback/volume.tsx";
import { albumOrder, artistOf, shuffled, songFrom, titleOf, type Song } from "./queue.ts";

/** Going back starts a song over once it played this long. */
const STARTED = 3;

const [songs, setSongs] = createSignal<readonly Song[]>([]);
const [index, goTo] = createSignal(-1);
/** The songs by their place in the queue, as they follow each other. */
const [order, arrange] = createSignal<readonly number[]>([]);
const [mixed, mix] = createSignal(false);
const [again, setAgain] = createSignal<Repeat>("None");
let track = 0;
let asked = 0;

/** The song that plays, or that was stopped. */
export const song = createMemo(() => songs()[index()] ?? null);
export const queue = createMemo(() => order().map((place) => songs()[place]!));
export const shuffling = mixed;
export const repeating = again;

const deck = createDeck("song", (heard) => {
  if (heard.what === "next") {
    goTo(untrack(following)!);
    deck.follow(untrack(song)?.duration ?? 0);
    begin();
  } else if (heard.what === "failed") notify(t("magpie-music-cant-play", { name: titleOf(untrack(song)!) }));
});
export const { time, length, playing, toggle } = deck;
export const pauseMusic = () => untrack(playing) && deck.play(false);

/** The song this many places further, if there is one. */
function beside(by: 1 | -1) {
  const all = order();
  const at = all.indexOf(index()) + by;
  return all[again() === "Playlist" ? (at + all.length) % all.length : at];
}
const following = () => (again() === "Track" ? index() : beside(1));
export const hasNext = createMemo(() => beside(1) !== undefined);

const owner: Owner = {
  playback() {
    const now = song()!;
    return {
      track,
      status: playing() ? "Playing" : "Paused",
      title: titleOf(now),
      artist: artistOf(now),
      album: now.album,
      art: now.art,
      path: now.path,
      length: length() || null,
      position: time(),
      rate: 1,
      volume: loudness(),
      shuffle: mixed(),
      repeat: again(),
      canNext: hasNext(),
      canPrevious: true,
    };
  },
  handle(action) {
    if (action.action === "play") deck.play();
    else if (action.action === "pause" || action.action === "stop") deck.play(false);
    else if (action.action === "toggle") toggle();
    else if (action.action === "next") next();
    else if (action.action === "previous") previous();
    else if (action.action === "seek") seek(time() + action.value);
    else if (action.action === "position") seek(action.value);
    else if (action.action === "volume") setLevel(action.value);
    else if (action.action === "shuffle") setShuffling(action.value);
    else if (action.action === "repeat") setRepeating(action.value);
  },
};

/** Tells the desktop about a change, also that this plays now. */
export const announce = () => untrack(() => song() && (playing() ? claim(owner) : report(owner)));

/** Has the song after this one follow without a gap. */
function prepare() {
  const next = untrack(following);
  void queueSong(next === undefined ? null : untrack(songs)[next]!.path);
  announce();
}
function begin() {
  track = nextTrack();
  prepare();
}
function start(place: number) {
  goTo(place);
  const { path, duration } = untrack(song)!;
  deck.open({ path }, duration ?? 0);
  begin();
}

/** Plays songs instead of the ones before, from one of them on. */
export function playSongs(all: readonly Song[], first: string) {
  asked++;
  const place = all.findIndex(({ path }) => path === first);
  batch(() => {
    setSongs(all);
    arrange(untrack(mixed) ? shuffled(all.length, place) : all.map((_, place) => place));
    start(place);
  });
}

/** Plays the songs of some files, from one of them on. */
export async function playFiles(paths: string[], first: string) {
  const mine = ++asked;
  const all = albumOrder((await readTags(paths)).map(songFrom));
  if (mine === asked) playSongs(all, first);
}

/** Puts songs after the others, and says how many of them weren't there yet. */
export async function enqueue(paths: string[]) {
  const known = new Set(untrack(songs).map(({ path }) => path));
  const fresh = paths.filter((path) => !known.has(path));
  if (!fresh.length) return 0;
  const added = (await readTags(fresh)).map(songFrom);
  batch(() => {
    const count = untrack(songs).length;
    setSongs((all) => [...all, ...added]);
    arrange((order) => [...order, ...added.map((_, place) => count + place)]);
  });
  prepare();
  return added.length;
}

/** Goes to a song of the queue, and says whether it's there. */
export function jumpTo(path: string): boolean {
  const place = untrack(songs).findIndex((song) => song.path === path);
  if (place < 0) return false;
  if (place === untrack(index)) deck.play();
  else batch(() => start(place));
  return true;
}

export function next() {
  const place = untrack(() => beside(1));
  if (place !== undefined) batch(() => start(place));
}

export function previous() {
  const place = untrack(time) > STARTED ? undefined : untrack(() => beside(-1));
  if (place === undefined) seek(0);
  else batch(() => start(place));
}

export function seek(to: number) {
  deck.seek(to);
  announce();
}

export function setShuffling(on: boolean) {
  mix(on);
  const count = untrack(songs).length;
  arrange(on ? shuffled(count, untrack(index)) : Array.from({ length: count }, (_, place) => place));
  prepare();
}

export function setRepeating(what: Repeat) {
  setAgain(what);
  prepare();
}

export const nextRepeat = () =>
  setRepeating(({ None: "Playlist", Playlist: "Track", Track: "None" } as const)[untrack(again)]);
