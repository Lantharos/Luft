import {
  batch,
  copyText,
  createMemo,
  createSignal,
  pasteText,
  shortcutKey,
  untrack,
  type Accessor,
  type Composition,
  type Key,
} from "@lantharos/adler";

interface Moment {
  text: string;
  anchor: number;
  caret: number;
}

type Edit = "type" | "erase" | "replace";

const REMEMBERED = 200;
const SHORTCUTS = new Set(["a", "c", "v", "x", "y", "z"]);
const boundaries = new Intl.Segmenter(undefined, { granularity: "grapheme" });

export const graphemes = (text: string) => [...boundaries.segment(text)];

/** The text, caret, selection and history behind a field, without how it looks. */
export function createEditor(props: {
  value: Accessor<string>;
  onChange: (text: string) => void;
  secret: () => boolean;
}) {
  const { value, secret } = props;
  const [anchor, setAnchor] = createSignal(0);
  const [caret, setCaret] = createSignal(0);
  const [composing, compose] = createSignal<Pick<Composition, "preedit" | "marked"> | null>(null);
  const [past, setPast] = createSignal<Moment[]>([]);
  const [future, setFuture] = createSignal<Moment[]>([]);
  let written: string | undefined;
  let last: { edit: Edit; caret: number } | undefined;

  const begin = () => Math.min(anchor(), caret());
  const end = () => Math.max(anchor(), caret());
  const selected = createMemo(() => begin() !== end());

  function select(from: number, to: number) {
    last = undefined;
    batch(() => {
      setAnchor(from);
      setCaret(to);
    });
  }
  const move = (to: number, extend = false) => select(extend ? untrack(anchor) : to, to);
  const selectAll = () => select(0, untrack(value).length);
  const moment = (): Moment => untrack(() => ({ text: value(), anchor: anchor(), caret: caret() }));

  function write({ text, anchor, caret }: Moment) {
    batch(() => {
      written = text;
      props.onChange(text);
      setAnchor(anchor);
      setCaret(caret);
    });
  }
  function replace(inserted: string, from = begin(), to = end(), edit: Edit = "replace") {
    const before = moment();
    if (!inserted && from === to) return;
    const after = from + inserted.length;
    const joins =
      last && last.edit === edit && last.caret === before.caret && edit !== "replace" && !/^\s/.test(inserted);
    batch(() => {
      if (!joins && !secret()) setPast((moments) => [...moments.slice(1 - REMEMBERED), before]);
      setFuture([]);
      write({ text: before.text.slice(0, from) + inserted + before.text.slice(to), anchor: after, caret: after });
    });
    last = { edit, caret: after };
  }
  function travel(from: typeof past, setFrom: typeof setPast, setTo: typeof setPast) {
    const moments = from();
    const target = moments.at(-1);
    if (!target) return;
    const here = moment();
    last = undefined;
    batch(() => {
      setFrom(moments.slice(0, -1));
      setTo((all) => [...all, here]);
      write(target);
    });
  }
  const undo = () => travel(past, setPast, setFuture);
  const redo = () => travel(future, setFuture, setPast);

  /** Whether the text changed from outside since the editor last wrote it. */
  const changed = () => written !== value();
  function forget() {
    written = untrack(value);
    last = undefined;
    batch(() => {
      setPast([]);
      setFuture([]);
    });
  }

  const copy = () => {
    if (selected() && !secret()) copyText(value().slice(begin(), end()));
  };
  const cut = () => {
    if (secret()) return;
    copy();
    replace("");
  };
  const paste = (allowed: () => boolean) =>
    pasteText((text) => {
      if (text && allowed()) replace(text.replace(/[\r\n\t]+/g, " ").replace(/[\x00-\x1f\x7f]/g, ""));
    });

  function step(from: number, direction: -1 | 1, word: boolean) {
    const text = value();
    if (word) {
      if (direction === -1) return from - (text.slice(0, from).match(/(?:[^\s/]+|\/+)?\s*$/u)?.[0].length ?? 0);
      return from + (text.slice(from).match(/^\s*(?:[^\s/]+|\/+)?/u)?.[0].length ?? 0);
    }
    const part = boundaries.segment(text).containing(direction === -1 ? from - 1 : from);
    return part ? part.index + (direction === 1 ? part.segment.length : 0) : from;
  }

  function apply({ before, after, commit, preedit, marked }: Composition) {
    batch(() => {
      if (before || after) replace("", caret() - before, caret() + after, "erase");
      if (commit) replace(commit, begin(), end(), selected() ? "replace" : "type");
      else if (preedit) replace("");
      compose(preedit ? { preedit, marked } : null);
    });
  }

  /** Handles editing keys, and says whether it did. */
  function press(key: Key, allowed: () => boolean): boolean {
    const letter = shortcutKey(key);
    if (key.ctrl) {
      if (letter === "a") selectAll();
      else if (letter === "c") copy();
      else if (letter === "x") cut();
      else if (letter === "v") paste(allowed);
      else if (letter === "z") key.shift ? redo() : undo();
      else if (letter === "y") redo();
      if (SHORTCUTS.has(letter)) return true;
    }
    switch (key.key) {
      case "Home":
        move(0, key.shift);
        return true;
      case "End":
        move(value().length, key.shift);
        return true;
      case "Left":
      case "Right": {
        const left = key.key === "Left";
        if (!key.shift && selected()) move(left ? begin() : end());
        else move(step(caret(), left ? -1 : 1, key.ctrl), key.shift);
        return true;
      }
      case "BackSpace":
      case "Delete": {
        if (selected()) replace("");
        else {
          const other = step(caret(), key.key === "BackSpace" ? -1 : 1, key.ctrl);
          replace("", Math.min(other, caret()), Math.max(other, caret()), "erase");
        }
        return true;
      }
    }
    if (key.ctrl || !key.text || /[\x00-\x1f\x7f]/.test(key.text)) return false;
    replace(key.text, begin(), end(), selected() ? "replace" : "type");
    return true;
  }

  return {
    anchor,
    caret,
    begin,
    end,
    selected,
    composing,
    canUndo: () => !secret() && past().length > 0,
    canRedo: () => !secret() && future().length > 0,
    select,
    move,
    selectAll,
    undo,
    redo,
    copy,
    cut,
    paste,
    changed,
    forget,
    apply,
    press,
    endComposing: () => compose(null),
  };
}

export type Editor = ReturnType<typeof createEditor>;
