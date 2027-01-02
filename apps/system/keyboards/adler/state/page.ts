import { batch, createRoot, createSignal, untrack } from "@lantharos/adler";
import { feed, post } from "@lantharos/adler/shell";
import { notifyError } from "@lantharos/kontur";
import { createLayoutEditor, type LayoutEditor } from "../layout/editor.ts";
import { createMethodEditor, type MethodEditor } from "../method/editor.ts";
import type { Layout, Method } from "../types.ts";
import { createViewer, type Viewer } from "../view/viewer.ts";
import { exists, first, type Made } from "./library.ts";
import { ask } from "./request.ts";

export type Page = { kind: Made["kind"] | "view"; id: string };
export type Open =
  | { kind: "layout"; id: string; editor: LayoutEditor }
  | { kind: "method"; id: string; editor: MethodEditor }
  | { kind: "view"; id: string; viewer: Viewer };

/** The page that was asked for, which is there once it’s been read. */
const [page, setPage] = createSignal<Page | null>(null);
const [open, setOpen] = createSignal<Open | null>(null);
/** Whether there’s only a layout to look at, which the window then leaves room for. */
const [focused, setFocused] = createSignal(false);
/** Whether it’s known what to show. */
const [ready, setReady] = createSignal(false);
export { page, open, focused, ready };

let dispose = () => {};

async function read({ kind, id }: Page): Promise<() => Open> {
  if (kind === "layout") {
    const layout = await ask<Layout>("layouts", "open", { id });
    return () => ({ kind, id, editor: createLayoutEditor(layout) });
  }
  if (kind === "method") {
    const method = await ask<Method>("methods", "open", { id });
    return () => ({ kind, id, editor: createMethodEditor(method) });
  }
  const layout = await ask<Layout & { custom: boolean }>("layouts", "view", { id });
  return () => ({ kind, id, viewer: createViewer(layout) });
}

/** Saves what’s open before it’s left. */
export async function saveOpen() {
  const now = untrack(open);
  if (now && now.kind !== "view") await now.editor.save();
}

function show(make: (() => Open) | null) {
  const before = dispose;
  batch(() => {
    createRoot((end) => {
      dispose = end;
      setOpen(make && make());
    });
    setReady(true);
  });
  before();
}

export async function openPage(next: Page | null) {
  const now = untrack(page);
  if (now && next?.kind === now.kind && next.id === now.id) return;
  setPage(next);
  setFocused(next?.kind === "view" && (untrack(focused) || !untrack(ready)));
  post("window.keep", next);
  void saveOpen();
  if (!next) return show(null);
  try {
    const make = await read(next);
    if (untrack(page) === next) show(make);
  } catch (error) {
    notifyError(error);
    if (untrack(page) === next) void openPage(untrack(first));
  }
}

/** Goes to another page after the open one was deleted. */
export function leaveDeleted() {
  setPage(null);
  void openPage(untrack(first));
}

const restored = untrack(feed<Page>("window.restored"));
/** The page to start on when nothing says otherwise. */
export const startPage = (): Page | null =>
  restored && (restored.kind === "view" || exists(restored as Made)) ? restored : first();
