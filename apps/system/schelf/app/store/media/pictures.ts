import { createSignal, scheme, type Accessor } from "@lantharos/adler";
import type { Item } from "../../catalog.ts";
import * as commands from "../../commands.ts";

/** Asks about each address once, and gives null until the answer is in. */
function once<T>(ask: (url: string) => Promise<T | null>) {
  const known = new Map<string, Accessor<T | null>>();
  return (url: string) => {
    const before = known.get(url);
    if (before) return before;
    const [answer, set] = createSignal<T | null>(null);
    known.set(url, answer);
    void ask(url).then((found) => set(() => found));
    return answer;
  };
}

export const picture = once(commands.picture);

/** The hue an icon is mostly painted in, or null while that isn’t known and for a grey one. */
export const tint = once(commands.tint);

export function path(url: string) {
  if (!url.startsWith("https://")) return () => url;
  const loaded = picture(url);
  return () => loaded()?.path ?? "";
}

/** The screenshot that says the most about an app, in the colours in use. */
export const cover = ({ art, artDark }: Item) => (scheme() === "dark" && artDark) || art;
