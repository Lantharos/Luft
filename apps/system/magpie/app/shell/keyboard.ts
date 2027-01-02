import { onKey, setFullscreen, shortcutKey, untrack, windowFullscreen, type Key } from "@lantharos/adler";
import { dialogOpen, textFocused } from "@lantharos/kontur";
import { changeLooks, changeVisualizer, looks, visualizer } from "../commands.ts";
import * as player from "../music/player.ts";
import { copyPhoto, printPhoto } from "../photo/actions.ts";
import { detailed, showDetails } from "../photo/details.tsx";
import { slideshow, startSlideshow, stopSlideshow } from "../photo/slideshow.ts";
import { viewport } from "../photo/view.tsx";
import { louder, toggleMuted } from "../playback/volume.tsx";
import { endSmall, small } from "../video/small.ts";
import { film } from "../video/view.tsx";
import { chooseToOpen } from "./files.ts";
import { stir, toggleFullscreen } from "./fullscreen.ts";
import { browse, browsed, close, group, open, standalone, step } from "./viewer.ts";

type Handler = (key: Key, name: string) => boolean | void;
type Keys = Record<string, () => unknown>;

/** Does what a key is for, if it's for anything. */
export function pressed(keys: Keys, name: string): boolean {
  const run = keys[name];
  run?.();
  return !!run;
}

function escape(): boolean {
  if (slideshow()) stopSlideshow();
  else if (windowFullscreen()) setFullscreen(false);
  else if (detailed() && open()?.kind === "image") showDetails(false);
  else if (open() && !standalone()) close();
  else if (!open() && browsed()) void browse(null);
  else return false;
  return true;
}

const common: Handler = ({ ctrl, alt, logo }, name) => {
  if (ctrl || logo) return pressed({ o: chooseToOpen }, name);
  const item = open();
  if (alt) return item?.kind === "image" && pressed({ Return: () => showDetails(!detailed()) }, name);
  if (name === "Escape") return escape();
  if (!item) return false;
  return pressed(
    {
      F11: toggleFullscreen,
      f: toggleFullscreen,
      ...(item.kind === "image" && { F9: () => changeLooks({ ...looks(), strip: !looks().strip }) }),
      ...(group() !== "document" && { Next: () => step(1), Prior: () => step(-1) }),
    },
    name,
  );
};

const photo: Handler = ({ ctrl, shift, alt }, name) => {
  const item = open();
  if (item?.kind !== "image" || alt) return false;
  if (ctrl) return pressed({ c: () => copyPhoto(item), p: () => printPhoto(item) }, name);
  const shown = viewport();
  return pressed(
    {
      Right: () => step(1, slideshow()),
      Left: () => step(-1, slideshow()),
      F5: startSlideshow,
      ...(shown && {
        plus: shown.zoomIn,
        equal: shown.zoomIn,
        KP_Add: shown.zoomIn,
        minus: shown.zoomOut,
        KP_Subtract: shown.zoomOut,
        "0": shown.fit,
        "1": () => shown.zoomTo(1),
        r: () => shown.turn(shift ? -1 : 1),
        h: shown.flip,
      }),
    },
    name,
  );
};

/** How far the arrow keys go in a film or song, and J and L in a film. In seconds. */
const [SKIP, LEAP] = [5, 10];
const sound = { Up: () => louder(1), Down: () => louder(-1), m: toggleMuted };

const video: Handler = ({ ctrl, alt }, name) => {
  const shown = film();
  if (!shown || alt) return false;
  if (ctrl) return pressed({ Right: () => step(1), Left: () => step(-1) }, name);
  const skip = (by: number) => shown.seek(shown.time() + by);
  const used = pressed(
    {
      ...sound,
      space: shown.toggle,
      k: shown.toggle,
      Right: () => skip(SKIP),
      Left: () => skip(-SKIP),
      l: () => skip(LEAP),
      j: () => skip(-LEAP),
      Home: () => shown.seek(0),
      ...(small() && { Escape: endSmall }),
    },
    name,
  );
  if (used) stir();
  return used;
};

const music: Handler = ({ ctrl, alt }, name) => {
  if (group() !== "audio" || alt) return false;
  if (ctrl) return pressed({ Right: player.next, Left: player.previous }, name);
  return pressed(
    {
      ...sound,
      space: player.toggle,
      Right: () => player.seek(player.time() + SKIP),
      Left: () => player.seek(player.time() - SKIP),
      s: () => player.setShuffling(!player.shuffling()),
      v: () => changeVisualizer({ ...visualizer(), on: !visualizer().on }),
    },
    name,
  );
};

/** The keys of whatever is open. */
export function followKeys() {
  onKey((key) => {
    if (dialogOpen() || textFocused()) return;
    const name = shortcutKey(key);
    return untrack(() => photo(key, name) || video(key, name) || music(key, name) || common(key, name) || false);
  });
}
