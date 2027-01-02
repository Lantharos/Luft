import { untrack } from "@lantharos/adler";
import { endPlayback, onMedia, reportPlayback, type MediaAction, type Playback } from "../commands.ts";

/** What plays, as the media controls of the desktop show it. */
export interface Owner {
  playback: () => Playback;
  handle: (action: MediaAction) => void;
}

let owner: Owner | undefined;
let tracks = 0;

/** Tells one thing that plays from the next. */
export const nextTrack = () => ++tracks;

/** Tells the desktop what changed, if it's this that has its media controls. */
export function report(from: Owner) {
  if (owner === from) void reportPlayback(untrack(from.playback));
}

/** Takes the media controls of the desktop over. */
export function claim(by: Owner) {
  owner = by;
  report(by);
}

export function release(by: Owner) {
  if (owner !== by) return;
  owner = undefined;
  void endPlayback();
}

onMedia((action) => untrack(() => owner?.handle(action)));
