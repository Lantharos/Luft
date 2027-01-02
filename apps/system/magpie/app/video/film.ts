import { batch, createEffect, createResource, createSignal, every, onCleanup, untrack } from "@lantharos/adler";
import {
  pickSubtitles,
  playAtRate,
  positions,
  readSubtitles,
  rememberPosition,
  subtitleFiles,
  type Item,
  type Track,
} from "../commands.ts";
import { pauseMusic } from "../music/player.ts";
import { createDeck } from "../playback/deck.ts";
import { claim, nextTrack, release, report, type Owner } from "../playback/media.ts";
import { loudness, setLevel } from "../playback/volume.tsx";
import { stayAwake } from "../shell/awake.ts";
import { stem } from "../shell/kinds.ts";
import { hasNext, hasPrevious, step } from "../shell/viewer.ts";

/** How often the place someone got to is kept. */
const KEEPS = 5000;

/** Where someone left a video. */
export const leftAt = ({ path, size }: Item) =>
  positions().find((known) => known.path === path && known.size === size);

/** Plays a video from where it was left. */
export function createFilm(item: Item) {
  const [size, shape] = createSignal<readonly [number, number] | null>(null);
  const [tracks, offer] = createSignal<Track[]>([]);
  const [caption, say] = createSignal<string | null>(null);
  /** The subtitles that are on, by their id or file. */
  const [subtitles, show] = createSignal<string | null>(null);
  const [rate, pace] = createSignal(1);
  const files = createResource(() => item.path, subtitleFiles);

  const deck = createDeck("film", (heard) => {
    if (heard.what === "opened") {
      shape(heard.size);
      offer(heard.subtitles);
    } else if (heard.what === "subtitle") say(heard.text);
    else if (heard.what === "ended") remember();
  });
  const { time, length, playing } = deck;
  const remember = () => {
    const [at, whole] = [untrack(time), untrack(length)];
    if (whole) void rememberPosition(item.path, item.size, at, whole);
  };

  const track = nextTrack();
  const owner: Owner = {
    playback: () => ({
      track,
      status: playing() ? "Playing" : "Paused",
      title: stem(item.name),
      path: item.path,
      length: length() || null,
      position: time(),
      rate: rate(),
      volume: loudness(),
      shuffle: false,
      repeat: "None",
      canNext: hasNext(),
      canPrevious: hasPrevious(),
    }),
    handle(action) {
      if (action.action === "play") deck.play();
      else if (action.action === "pause" || action.action === "stop") deck.play(false);
      else if (action.action === "toggle") deck.toggle();
      else if (action.action === "next") step(1);
      else if (action.action === "previous") step(-1);
      else if (action.action === "seek") seek(time() + action.value);
      else if (action.action === "position") seek(action.value);
      else if (action.action === "volume") setLevel(action.value);
      else if (action.action === "rate") setRate(action.value);
    },
  };
  function seek(to: number) {
    deck.seek(to);
    report(owner);
  }
  function setRate(to: number) {
    pace(to);
    void playAtRate("film", to);
    report(owner);
  }

  pauseMusic();
  deck.open({ path: item.path, at: untrack(() => leftAt(item))?.at });
  claim(owner);
  createEffect(() => {
    length();
    loudness();
    report(owner);
  });
  createEffect(() => {
    if (!playing()) return;
    claim(owner);
    stayAwake();
    const stop = every(KEEPS, remember);
    onCleanup(() => {
      stop();
      remember();
      report(owner);
    });
  });
  onCleanup(() => {
    remember();
    release(owner);
    deck.close();
  });

  return {
    ...deck,
    seek,
    size,
    caption,
    subtitles,
    tracks,
    files: () => files() ?? [],
    pick(id: string | null, file = false) {
      batch(() => {
        show(id);
        say(null);
      });
      void (id && file ? readSubtitles(id) : pickSubtitles(id));
    },
    rate,
    setRate,
  };
}

export type Film = ReturnType<typeof createFilm>;
