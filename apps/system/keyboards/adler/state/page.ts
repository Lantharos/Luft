import { batch, createRoot, createSignal, createTask, keep, restored, untrack } from "@lantharos/adler";
import { notifyError } from "@lantharos/kontur";
import { openLayout, openMethod, viewLayout, type Made } from "../commands.ts";
import { createLayoutEditor, type LayoutEditor } from "../layout/editor.ts";
import { createMethodEditor, type MethodEditor } from "../method/editor.ts";
import { createViewer, type Viewer } from "../view/viewer.ts";
import { exists, first } from "./library.ts";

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
    const layout = await openLayout(id);
    return () => ({ kind, id, editor: createLayoutEditor(layout) });
  }
  if (kind === "method") {
    const method = await openMethod(id);
    return () => ({ kind, id, editor: createMethodEditor(method) });
  }
  const viewed = await viewLayout(id);
  return () => ({ kind, id, viewer: createViewer(viewed) });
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

/** Makes something for a dialog, which then closes and leaves it open. Nothing is made when the person changes their mind. */
export const createMaking = (close: () => void) =>
  createTask(async (make: () => Promise<Made | null>) => {
    const made = await make();
    if (!made) return;
    close();
    void openPage(made);
  });

/** Goes to another page after the open one was deleted. */
export function leaveDeleted() {
  setPage(null);
  void openPage(untrack(first));
}

const last = restored<Page>();
keep(page);
/** The page to start on when nothing says otherwise. */
export const startPage = (): Page | null => (last && (last.kind === "view" || exists(last as Made)) ? last : first());
