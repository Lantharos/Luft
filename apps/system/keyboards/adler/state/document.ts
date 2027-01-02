import { after, batch, createSignal, untrack } from "@lantharos/adler";
import { notifyError } from "@lantharos/kontur";

const MERGED_WITHIN = 900;
const REMEMBERED = 200;

interface Options<T> {
  save: (value: T) => Promise<unknown>;
  saveAfter: number;
  /** Types with it from now on, a moment after it changed. */
  load: (value: T) => Promise<unknown>;
  loadAfter: number;
}

/** Something that’s saved and tried out as it’s edited, with its history. */
export function createDocument<T>(opened: T, { save: store, saveAfter, load, loadAfter }: Options<T>) {
  const [value, set] = createSignal<T>(opened);
  const [past, setPast] = createSignal<T[]>([]);
  const [future, setFuture] = createSignal<T[]>([]);
  let merging = { what: "", at: 0 };
  let saved = true;
  let cancelSave = () => {};
  let cancelLoad = () => {};

  async function save() {
    cancelSave();
    if (saved) return;
    saved = true;
    try {
      await store(untrack(value));
    } catch (error) {
      saved = false;
      notifyError(error);
    }
  }

  function change(next: T) {
    set(() => next);
    saved = false;
    cancelSave();
    cancelLoad();
    cancelSave = after(saveAfter, () => void save());
    cancelLoad = after(loadAfter, () => void load(next).catch(notifyError));
  }

  /** Changes it. Edits of the same thing in a row are undone together, no matter how slow when it’s `lasting`. */
  function edit(what: string, apply: (current: T) => T, lasting = false) {
    const current = untrack(value);
    const now = Date.now();
    const merges = what === merging.what && (lasting || now - merging.at < MERGED_WITHIN);
    merging = { what, at: now };
    batch(() => {
      if (!merges) setPast((all) => [...all.slice(1 - REMEMBERED), current]);
      setFuture([]);
      change(apply(current));
    });
  }

  /** Takes the last edit back as if it never happened, if it was of this. */
  function forget(what: string) {
    if (merging.what !== what) return false;
    merging = { what: "", at: 0 };
    batch(() => {
      change(untrack(past).at(-1)!);
      setPast((all) => all.slice(0, -1));
    });
    return true;
  }

  function travel(from: typeof past, setFrom: typeof setPast, setTo: typeof setPast) {
    const moments = untrack(from);
    if (!moments.length) return;
    merging = { what: "", at: 0 };
    batch(() => {
      setFrom(moments.slice(0, -1));
      setTo((all) => [...all, untrack(value)]);
      change(moments.at(-1)!);
    });
  }

  void load(opened).catch(notifyError);
  return {
    value,
    edit,
    forget,
    undo: () => travel(past, setPast, setFuture),
    redo: () => travel(future, setFuture, setPast),
    canUndo: () => past().length > 0,
    canRedo: () => future().length > 0,
    reload: () => void load(untrack(value)).catch(notifyError),
    save,
    /** Forgets what wasn’t saved yet, for something that’s being deleted. */
    discard() {
      cancelSave();
      cancelLoad();
      saved = true;
    },
  };
}

export type Document<T> = ReturnType<typeof createDocument<T>>;
