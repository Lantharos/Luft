import { after, createEffect, createMemo, createSignal, onCleanup, untrack } from "@lantharos/adler";
import { feed, post } from "@lantharos/adler/shell";
import { locked } from "../permissions/policy.tsx";
import type { UpdateResult } from "../updates/model.ts";
import { preview, type Response } from "./data.ts";

const [installedFiles, remember] = createSignal<string[]>([]);
export const completed = installedFiles;
const [checking, setChecking] = createSignal(false);
const response = feed<Response<UpdateResult> & { revision: number }>("schelf.updates");
const [found, publish] = createSignal<ReturnType<typeof response>>(undefined);
export { found, checking };
/** How many updates there are. */
export const waiting = createMemo(() => found()?.data?.apps.length ?? 0);
const finished = feed<{ key: string }>("schelf.finished");
export function enqueue(action: { key: string; name: string; revision?: number }, keys = [action.key]) {
  if (
    action.revision !== undefined &&
    !preview() &&
    !checking() &&
    !locked(action.key) &&
    action.revision === found()?.revision
  )
    post("schelf.update", { keys, title: action.name, revision: action.revision });
}

export function checkOnce() {
  if (!untrack(preview) && !untrack(found)) check();
}
export function check() {
  if (untrack(checking)) return;
  setChecking(true);
  post("schelf.check", null);
}
export function listen() {
  let recheck = false;
  const refreshUpdates = () => {
    if (untrack(checking)) recheck = true;
    else if (untrack(found)) check();
  };
  const updated = feed<string[]>("schelf.updated");
  createEffect(() => {
    const keys = updated();
    if (!keys) return;
    const done = new Set(keys);
    publish((current) =>
      current?.data
        ? { ...current, data: { ...current.data, apps: current.data.apps.filter((app) => !done.has(app.key)) } }
        : current,
    );
    if (untrack(checking)) recheck = true;
    onCleanup(after(200, () => post("schelf.inventory", null)));
  });
  const external = feed<number>("schelf.external");
  createEffect(() => {
    if (external()) {
      post("schelf.inventory", null);
      refreshUpdates();
    }
  });
  createEffect(() => {
    const latest = response();
    if (!latest) return;
    publish(latest);
    setChecking(false);
    if (recheck) {
      recheck = false;
      check();
    }
  });
  createEffect(() => {
    const key = finished()?.key;
    if (!key) return;
    if (key.startsWith("remove/")) remember([]);
    if (key.startsWith("file/")) remember((previous) => [...previous, key]);
    if (key.startsWith("source/")) post("schelf.sources", null);
    post("schelf.inventory", null);
    refreshUpdates();
  });
}
