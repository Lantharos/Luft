import { createEffect, createSignal, onCleanup, untrack } from "@lantharos/adler";
import { feed, post } from "@lantharos/adler/shell";
import { t, type IconName, type MenuItem } from "@lantharos/kontur";
import type { Browser, Entry } from "../model.ts";

interface Response {
  id: number;
  data: unknown;
  error?: string;
}
const response = feed<Response | null>("rover.connection");
export const folders = feed<string[]>("rover.vaultFolders");
const pending = new Map<number, (response: Response) => void>();
let last = 0;

createEffect(() => {
  const latest = response();
  const answer = latest && pending.get(latest.id);
  if (!answer) return;
  pending.delete(latest.id);
  post("rover.answered", null);
  untrack(() => answer(latest));
});

export const item = (key: string, icon: IconName, run: () => void): MenuItem => ({ label: t(key), icon, onClick: run });
export function uri(path: string) {
  return "file://" + path.split("/").map(encodeURIComponent).join("/");
}
export function path(entry: Pick<Entry, "uri">) {
  if (!entry.uri.startsWith("file:///")) return "";
  try {
    return decodeURIComponent(entry.uri.slice(7));
  } catch {
    return "";
  }
}

export type Task = ReturnType<typeof task>;

/** One thing at a time for the vault or cloud service to do. Answers are dropped once whoever asked is gone. */
export function task(channel: "vault" | "cloud") {
  const [busy, start] = createSignal(false);
  const [error, fail] = createSignal("");
  let gone = false;
  onCleanup(() => (gone = true));
  const run = <T,>(request: unknown, done: (data: T) => void, failed: (error: string) => void = fail) => {
    if (busy()) return;
    const id = ++last;
    pending.set(id, ({ data, error }) => {
      start(false);
      if (gone) return;
      if (error) failed(error);
      else done(data as T);
    });
    fail("");
    start(true);
    post("rover." + channel, [id, request]);
  };
  return { busy, error, fail, run };
}

interface Told {
  /** What to say while it’s happening. */
  doing?: string;
  /** What to say once it has happened. */
  done?: string;
}

/** Does something in the cloud, telling how it went in the corner of the window. */
export function cloudAction(app: Browser, request: unknown, told: Told = {}, use?: (data: string) => void) {
  if (told.doing) app.say({ title: told.doing, busy: true });
  task("cloud").run<string>(
    request,
    (data) => {
      use?.(data);
      app.say(told.done ? { title: told.done } : null);
      app.reload();
    },
    (error) => {
      app.say(null);
      app.fail(error);
    },
  );
}
