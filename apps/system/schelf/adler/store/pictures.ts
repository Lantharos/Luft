import { createEffect, createSignal, feed, post, scheme, type Accessor, type Setter } from "@lantharos/adler";
import type { Item } from "../catalog.ts";

interface Picture {
  url: string;
  path: string;
  size: [width: number, height: number] | null;
}
interface Tint {
  url: string;
  hue: number | null;
}

const pictures = new Map<string, [Accessor<Picture | null>, Setter<Picture | null>]>();
const tints = new Map<string, [Accessor<number | null>, Setter<number | null>]>();

export function loadPictures() {
  const picture = feed<Picture>("schelf.image");
  const tint = feed<Tint>("schelf.tint");
  createEffect(() => {
    const loaded = picture();
    if (loaded) pictures.get(loaded.url)?.[1](loaded);
  });
  createEffect(() => {
    const found = tint();
    if (found) tints.get(found.url)?.[1](found.hue);
  });
}

function ask<T>(known: Map<string, [Accessor<T | null>, Setter<T | null>]>, topic: string, url: string) {
  let slot = known.get(url);
  if (!slot) {
    slot = createSignal<T | null>(null);
    known.set(url, slot);
    post(topic, url);
  }
  return slot[0];
}

export const picture = (url: string) => ask(pictures, "schelf.image", url);

/** The hue an icon is mostly painted in, or null while that isn’t known and for a grey one. */
export const tint = (icon: string) => ask(tints, "schelf.tint", icon);

export function path(url: string) {
  if (!url.startsWith("https://") && !url.startsWith("bundled:")) return () => url;
  const loaded = picture(url);
  return () => loaded()?.path ?? "";
}

/** The screenshot that says the most about an app, in the colours in use. */
export function cover({ screenshots = [] }: Item) {
  return screenshots.find((url) => url.endsWith(`/${scheme()}.webp`)) ?? screenshots[0];
}
