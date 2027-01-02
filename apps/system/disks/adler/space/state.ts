import { batch, createEffect, createMemo, createSignal, untrack } from "@lantharos/adler";
import { feed } from "@lantharos/adler/shell";
import { t } from "@lantharos/kontur";
import { inner, volumeName } from "../format.ts";
import { measuredByParts } from "../state/drives.ts";
import { ask, askToOpen } from "../state/request.ts";
import type { SpaceUpdate, Volume } from "../state/types.ts";
import { run } from "../state/work.ts";

interface Place {
  name: string;
  /** Left out for Luft’s own drive, which is measured by its parts. */
  folder?: string;
}

const [place, setPlace] = createSignal<Place | null>(null);
const [path, setPath] = createSignal<string[]>([]);
const [known, learn] = createSignal<SpaceUpdate | null>(null);
/** The folder that’s looked at, by the names on the way to it, or nothing while drives are. */
export { path, known as measured };
export const open = () => !!place();

const same = (a: string[], b: string[]) => a.length === b.length && a.every((part, index) => part === b[index]);

const arrived = feed<SpaceUpdate>("disks.space");
function follow(update: SpaceUpdate | undefined) {
  const last = known();
  if (!update || !last || update.scan !== last.scan || update.seconds < last.seconds) return;
  if (!update.view || same(update.view.path, path())) learn(update);
}
createEffect(() => {
  const update = arrived();
  untrack(() => follow(update));
});

/** What’s in the folder, or Luft’s parts when it’s the top of its own drive. */
export const view = createMemo(() => known()?.view ?? null);
export const parts = createMemo(() => (path().length ? null : (known()?.parts ?? null)));

const names = ([top, ...rest]: string[]) =>
  place()?.folder === undefined && top === "home" ? [t("disks-space-part-files"), ...rest] : [top!, ...rest];
export const title = createMemo(() => (path().length ? names(path()).at(-1)! : (place()?.name ?? "")));

async function scan(at: Place, to: string[] = []) {
  const given = at.folder === undefined ? {} : { path: at.folder };
  const started = await ask<SpaceUpdate>("space", at.folder === undefined ? "scanLuft" : "scan", given);
  const update = to.length ? await ask<SpaceUpdate>("space", "view", { path: to }) : started;
  batch(() => {
    setPlace(at);
    setPath(to);
    learn(update);
  });
  untrack(() => follow(arrived()));
}

export const openFolder = (folder: string) =>
  run("space", () => scan({ name: folder.split("/").filter(Boolean).at(-1) ?? folder, folder }));

export const openVolume = (volume: Volume) =>
  run(volume.block, () =>
    scan({ name: volumeName(volume), folder: measuredByParts(volume) ? undefined : inner(volume).mountPoints[0] }),
  );

export const refresh = () => run("space", () => scan(untrack(place)!, untrack(path)));

export const go = (to: string[]) =>
  run("space", async () => {
    const update = await ask<SpaceUpdate>("space", "view", { path: to });
    batch(() => {
      setPath(to);
      learn(update);
    });
  });

export function close() {
  if (!untrack(place)) return;
  batch(() => {
    setPlace(null);
    setPath([]);
    learn(null);
  });
  void ask("space", "stop");
}

export function up() {
  const at = untrack(path);
  if (at.length) go(at.slice(0, -1));
  else close();
}

export const show = (item: string[]) => run("space", () => askToOpen("space", "show", { path: item }));
export const trash = (item: string[]) =>
  ask<SpaceUpdate>("space", "trash", { path: item }).then((update) => learn(update));
export const clean = (what: string) => ask("space", "clean", { what }).finally(refresh);
