import { batch, createSignal, untrack } from "@lantharos/adler";
import { closePlayer, openPlayer, play, seek, volume, type Heard, type Plays } from "../commands.ts";

interface Opening {
  path: string;
  at?: number;
  rate?: number;
  playing?: boolean;
}

/** Plays one video or song at a time, and hears everything about it. Times are in seconds. */
export function createDeck(which: Plays, hear: (heard: Heard) => void) {
  const [time, moveTo] = createSignal(0);
  const [length, measure] = createSignal(0);
  const [playing, run] = createSignal(false);
  /** What a file needs that can't be played, once it failed. */
  const [failed, fail] = createSignal<string[] | null>(null);
  let opened = 0;

  function listen(heard: Heard) {
    if (heard.what === "opened") measure(heard.duration ?? untrack(length));
    else if (heard.what === "state") {
      moveTo(heard.position);
      if (heard.duration) measure(heard.duration);
      run(heard.playing);
    } else if (heard.what === "ended") run(false);
    else if (heard.what === "failed") {
      run(false);
      fail(heard.codecs);
    }
    hear(heard);
  }
  return {
    time,
    length,
    playing,
    failed,
    /** Takes `expected` for the length until the file says how long it is. */
    open({ path, at = 0, rate = 1, playing = true }: Opening, expected = 0) {
      const mine = ++opened;
      const { level, muted } = untrack(volume);
      batch(() => {
        moveTo(at);
        measure(expected);
        fail(null);
        run(playing);
      });
      void openPlayer(
        which,
        path,
        { at, playing, rate, volume: level, muted },
        (heard) => mine === opened && batch(() => listen(heard)),
      ).catch(() => mine === opened && batch(() => listen({ what: "failed", codecs: [] })));
    },
    close() {
      opened++;
      run(false);
      void closePlayer(which);
    },
    play: (on = true) => void play(which, on),
    toggle: () => void play(which, !untrack(playing)),
    seek(to: number) {
      const end = untrack(length);
      const target = Math.max(0, end ? Math.min(end, to) : to);
      moveTo(target);
      void seek(which, target);
    },
    /** Goes on to what was queued, which starts by itself. */
    follow(expected = 0) {
      batch(() => {
        moveTo(0);
        measure(expected);
      });
    },
  };
}

export type Deck = ReturnType<typeof createDeck>;
