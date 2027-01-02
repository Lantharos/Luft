import { onKey, setFullscreen, shortcutKey, untrack, windowFullscreen, type Key } from "@lantharos/adler";
import { dialogOpen, textFocused } from "@lantharos/kontur";
import { changeLooks, looks } from "../commands.ts";
import { copyPhoto, printPhoto } from "../photo/actions.ts";
import { detailed, showDetails } from "../photo/details.tsx";
import { slideshow, startSlideshow, stopSlideshow } from "../photo/slideshow.ts";
import { viewport } from "../photo/view.tsx";
import { chooseToOpen } from "./files.ts";
import { toggleFullscreen } from "./fullscreen.ts";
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
      ...(group() === "visual" && { F9: () => changeLooks({ ...looks(), strip: !looks().strip }) }),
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

/** The keys of whatever is open. */
export function followKeys() {
  onKey((key) => {
    if (dialogOpen() || textFocused()) return;
    const name = shortcutKey(key);
    return untrack(() => photo(key, name) || common(key, name) || false);
  });
}
