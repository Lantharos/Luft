import { createMemo, createSignal } from "@lantharos/adler";
import { createDocument } from "../state/document.ts";
import { ask } from "../state/request.ts";
import type { Method, Rule } from "../types.ts";

const SAVE_AFTER = 500;
const LOAD_AFTER = 150;

export type Table = "rules" | "words" | "sequences";
export type Detail = Exclude<keyof Method, Table | "id">;

export interface Entry extends Rule {
  uid: number;
}
type Draft = Omit<Method, Table> & Record<Table, Entry[]>;

let last = 0;
const entry = (rule: Rule): Entry => ({ ...rule, uid: ++last });

/** What a method is without its unfinished entries. */
function finished(draft: Draft): Method {
  const rules = (entries: Entry[]) =>
    entries
      .filter(({ keys, text }) => keys && text)
      .map(({ keys, text, after }) => (after ? { keys, text, after } : { keys, text }));
  return { ...draft, rules: rules(draft.rules), words: rules(draft.words), sequences: rules(draft.sequences) };
}

/** An input method that’s open, and the ways to change it. */
export function createMethodEditor(opened: Method) {
  const draft: Draft = {
    ...opened,
    rules: opened.rules.map(entry),
    words: opened.words.map(entry),
    sequences: opened.sequences.map(entry),
  };
  const document = createDocument<Draft>(draft, {
    save: (method) => ask("methods", "save", { method: finished(method) }),
    saveAfter: SAVE_AFTER,
    load: (method) => ask("typing", "method", { method: finished(method) }),
    loadAfter: LOAD_AFTER,
  });
  const { value: method, edit } = document;
  let fresh = 0;
  const [table, show] = createSignal<Table>(opened.rules.length || !opened.words.length ? "rules" : "words");
  const entries = createMemo(() => method()[table()]);

  /** The entries another one has the same keys as. Words can share theirs, since there’s a choice. */
  const repeated = createMemo(() => {
    const found = new Set<number>();
    if (table() === "words") return found;
    const seen = new Map<string, number>();
    for (const { uid, keys, after } of entries()) {
      if (!keys) continue;
      const same = `${keys}\0${after ?? ""}`;
      const first = seen.get(same);
      if (first === undefined) seen.set(same, uid);
      else found.add(uid).add(first);
    }
    return found;
  });

  const change = (what: string, apply: (entries: Entry[]) => Entry[], lasting = false) => {
    const at = table();
    edit(what, (now) => ({ ...now, [at]: apply(now[at]) }), lasting);
  };
  const remove = (uid: number) => change(`remove:${uid}`, (all) => all.filter((each) => each.uid !== uid));
  return {
    ...document,
    method,
    table,
    show,
    entries,
    repeated,
    setDetail: <D extends Detail>(detail: D, value: Method[D]) =>
      edit(`detail:${detail}`, (now) => ({ ...now, [detail]: value })),
    /** Adds an entry to fill in, which is undone in one go. */
    add() {
      const added = entry({ keys: "", text: "" });
      fresh = added.uid;
      change(`new:${fresh}`, (all) => [...all, added], true);
      return fresh;
    },
    update(uid: number, field: keyof Rule, text: string) {
      const what = uid === fresh ? `new:${uid}` : `${uid}:${field}`;
      change(what, (all) => all.map((each) => (each.uid === uid ? { ...each, [field]: text } : each)), uid === fresh);
    },
    /** Takes an entry out again when nothing was written in it. */
    close({ uid, keys, text }: Entry) {
      fresh = 0;
      if (!keys && !text && !document.forget(`new:${uid}`)) remove(uid);
    },
    remove,
  };
}

export type MethodEditor = ReturnType<typeof createMethodEditor>;
