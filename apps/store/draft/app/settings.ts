import { createMemo, createSignal } from "@lantharos/adler";
import { changeSettings, settings, type Settings, type View } from "./commands.ts";
import { folder } from "./folder/tree.ts";
import { opened } from "./workspace/tabs.ts";

export const TEXT_SIZES = { least: 10, most: 28, usual: 14 };
/** The narrowest window with room for the files of a folder, and for a text beside the way it reads. */
const ROOMY = 680;
const WIDE = 900;

export const [width, resize] = createSignal(WIDE);

export const hasRoomForFiles = createMemo(() => width() >= ROOMY);
export const hasRoomForBoth = createMemo(() => width() >= WIDE);
export const filesShown = createMemo(() => !!folder() && settings().files && hasRoomForFiles());

/** How the document in front is shown. Only Markdown reads in another way than it is written. */
export const view = createMemo<View>(() => {
  if (!opened()?.file().markdown) return "write";
  const wanted = settings().view;
  return wanted === "both" && !hasRoomForBoth() ? "write" : wanted;
});

export function change(patch: Partial<Settings>) {
  void changeSettings({ ...settings(), ...patch });
}

/** Makes the text a step larger or smaller, or as large as usual with 0. */
export function zoom(by: number) {
  const { least, most, usual } = TEXT_SIZES;
  change({ textSize: by ? Math.min(most, Math.max(least, settings().textSize + by)) : usual });
}

/** Brings the text itself to the front, for something that happens in it. */
export const showText = () => view() === "read" && change({ view: "write" });

export const toggleReading = () => change({ view: view() !== "write" ? "write" : hasRoomForBoth() ? "both" : "read" });
