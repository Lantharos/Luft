import { createEffect, createSignal, onCleanup, untrack, type Accessor } from "@lantharos/adler";
import { drawPage, forgetPages, type Cut } from "../commands.ts";

/** A part of a page that should be in sight. */
export interface Wanted {
  key: string;
  page: number;
  scale: number;
  /** What has to be in the picture, in its pixels. */
  seen: Cut;
  /** What is drawn when it isn't. */
  cut: Cut;
}

/** A part of a page that was drawn in the image `frame:<name>`. */
export interface Drawn {
  name: string;
  page: number;
  scale: number;
  cut: Cut;
}

const holds = (cut: Cut, seen: Cut) =>
  cut.x <= seen.x &&
  cut.y <= seen.y &&
  cut.x + cut.width >= seen.x + seen.width &&
  cut.y + cut.height >= seen.y + seen.height;

const shows = (drawn: Drawn | undefined, { page, scale, seen }: Wanted) =>
  drawn?.page === page && drawn.scale === scale && holds(drawn.cut, seen);

let made = 0;

/** Keeps pictures of what is wanted of a document's pages, drawing them one by one in their order. */
export function createDrawing(id: number, wanted: Accessor<Wanted[]>) {
  const [drawn, keep] = createSignal<ReadonlyMap<string, Drawn>>(new Map());
  const unseen = new Set<Wanted>();
  let drawing = false;
  let ended = false;

  function put(key: string, picture: Drawn | null) {
    const next = new Map(untrack(drawn));
    const before = next.get(key);
    if (picture) next.set(key, picture);
    else next.delete(key);
    keep(next);
    if (before) void forgetPages([before.name]);
  }
  async function draw() {
    if (drawing) return;
    drawing = true;
    for (;;) {
      const next = ended
        ? undefined
        : untrack(wanted).find((want) => !unseen.has(want) && !shows(untrack(drawn).get(want.key), want));
      if (!next) break;
      const { key, page, scale, cut } = next;
      const name = `page-${++made}`;
      const done = await drawPage(id, page, name, scale, cut);
      if (!done) unseen.add(next);
      else if (ended || !untrack(wanted).some((want) => want.key === key)) void forgetPages([name]);
      else put(key, { name, page, scale, cut });
    }
    drawing = false;
  }
  createEffect(() => {
    const keys = new Set(wanted().map(({ key }) => key));
    unseen.clear();
    for (const key of untrack(drawn).keys()) if (!keys.has(key)) put(key, null);
    void draw();
  });
  onCleanup(() => {
    ended = true;
    void forgetPages([...untrack(drawn).values()].map(({ name }) => name));
  });
  return (key: string) => drawn().get(key);
}
