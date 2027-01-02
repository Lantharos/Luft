import { batch, createMemo, createSignal, untrack } from "@lantharos/adler";
import { notify } from "../state/notice.ts";
import { createDocument } from "../state/document.ts";
import { ask } from "../state/request.ts";
import { guessGeometry, type Geometry } from "../board/geometry.ts";
import { usesAltGr } from "../board/levels.ts";
import { t } from "@lantharos/kontur";
import { NOTHING, type DeadKey, type Layout, type Levels, type Options, type Pair, type Sign } from "../types.ts";
import { issuesOf, pairProblems, typeable } from "./issues.ts";
import { lettersOf, wantedAt } from "./letters.ts";
import { shapeOf, keepShape } from "./shape.ts";
import { standardTables } from "./standard.ts";
import { capitals, replaceOnKeys, signOf, standardName, without } from "./table.ts";

const SAVE_AFTER = 400;
const LOAD_AFTER = 120;

export type Detail = "name" | "short" | "language";

/** A layout that’s open, what’s being looked at on it, and the ways to change it. */
export function createLayoutEditor(opened: Layout) {
  const document = createDocument<Layout>(opened, {
    save: (layout) => ask("layouts", "save", { layout }),
    saveAfter: SAVE_AFTER,
    load: (layout) => ask("typing", "layout", { layout }),
    loadAfter: LOAD_AFTER,
  });
  const { value: layout, edit } = document;
  const [selected, setSelected] = createSignal<string | null>(null);
  const [level, setLevel] = createSignal(0);
  const [deadKey, setDeadKey] = createSignal<string | null>(null);
  const [placing, place] = createSignal<string | null>(null);
  const [latched, latch] = createSignal<ReadonlySet<string>>(new Set());
  const [pressed, press] = createSignal<ReadonlySet<string>>(new Set());
  const [shape, setShape] = createSignal<Geometry>(shapeOf(opened.id) ?? guessGeometry(opened.base));

  const altGr = createMemo(() => usesAltGr(layout().keys));
  const levels = (name: string): Levels => layout().keys[name] ?? NOTHING;
  const own = (keysym: string | null) => layout().dead.find((each) => each.keysym === keysym);
  const letters = createMemo(() => lettersOf(layout().language));

  /** The ones the layout’s language needs first, then the usual ones. */
  function inOrder(accents: DeadKey[]) {
    const order = [...standardTables().keys()];
    const rank = (each: DeadKey) => wantedAt(each, letters()) ?? 100 + order.indexOf(each.keysym);
    return accents.toSorted((one, other) => rank(one) - rank(other));
  }
  /** The dead keys of this layout. */
  const deadKeys = createMemo<DeadKey[]>(() => {
    const { keys, dead } = layout();
    const found = new Map(dead.map((each) => [each.keysym, each]));
    const standard = standardTables();
    for (const { kind, keysym } of Object.values(keys).flat()) {
      const table = kind === "dead" && !found.has(keysym) && standard.get(keysym);
      if (table) found.set(keysym, table);
    }
    return inOrder([...found.values()]);
  });
  const openDead = createMemo(() => deadKeys().find(({ keysym }) => keysym === deadKey()));
  const characters = createMemo(() => typeable(layout()));
  const problems = (dead: DeadKey) => (own(dead.keysym) ? pairProblems(dead, characters()) : new Map<number, string>());
  const issues = createMemo(() => issuesOf(layout(), shape(), altGr()));

  const select = (name: string | null, at?: number) =>
    batch(() => {
      setSelected(name);
      if (at !== undefined) setLevel(at);
    });
  const showDead = (keysym: string | null) =>
    batch(() => {
      select(null);
      place(null);
      setDeadKey(keysym);
    });

  const assign = (name: string, at: number, sign: Sign) =>
    edit(`key:${name}:${at}:${sign.keysym}`, (now) => ({
      ...now,
      keys: { ...now.keys, [name]: (now.keys[name] ?? NOTHING).map((old, index) => (index === at ? sign : old)) as Levels },
    }));
  const setDetail = (detail: Detail, text: string) => edit(`detail:${detail}`, (now) => ({ ...now, [detail]: text }));
  const setOptions = (options: Options) => edit("options", (now) => ({ ...now, options }));

  const freeKeysym = () =>
    ask<string>("layouts", "freeKeysym", { id: opened.id, taken: untrack(layout).dead.map(({ keysym }) => keysym) });
  const changeOwn = (what: string, keysym: string, change: (dead: DeadKey) => DeadKey) =>
    edit(`dead:${keysym}:${what}`, (now) => {
      const dead = now.dead.map((each) => (each.keysym === keysym ? change(each) : each));
      const [before, after] = [now.dead, dead].map((all) => all.find((each) => each.keysym === keysym)!);
      const redrawn = before!.symbol !== after!.symbol;
      return { ...now, dead, keys: redrawn ? replaceOnKeys(now.keys, keysym, signOf(after!)) : now.keys };
    });

  const copies = new Map<string, Promise<string>>();
  /** Changes a dead key. One that comes with the system is copied first, and the copy takes its place on the keys. */
  async function changeDead(what: string, keysym: string, change: (dead: DeadKey) => DeadKey) {
    if (untrack(() => own(keysym))) return changeOwn(what, keysym, change);
    const copied = copies.get(keysym);
    if (copied) return changeDead(what, await copied, change);
    const copying = freeKeysym();
    copies.set(keysym, copying);
    const free = await copying;
    copies.delete(keysym);
    const copy = change({ ...untrack(standardTables).get(keysym)!, keysym: free, name: standardName(keysym) });
    batch(() => {
      edit(`dead:${free}:${what}`, (now) => ({
        ...now,
        dead: [...now.dead, copy],
        keys: replaceOnKeys(now.keys, keysym, signOf(copy)),
      }));
      if (untrack(deadKey) === keysym) setDeadKey(free);
    });
  }
  async function addDead() {
    const keysym = await freeKeysym();
    const name = t("keyboards-dead-default-name", { number: untrack(layout).dead.length + 1 });
    const made: DeadKey = { keysym, name, symbol: "◌", spacing: "", pairs: [] };
    edit("dead:add", (now) => ({ ...now, dead: [...now.dead, made] }));
    return made;
  }
  function removeDead(keysym: string) {
    edit(`dead:remove:${keysym}`, (now) => ({ ...now, ...without(now.keys, now.dead, keysym) }));
    showDead(null);
  }

  /** Sets what comes out of a dead key and the key after it, or nothing. */
  function setResult(keysym: string, base: string, result: Pick<Pair, "text" | "next"> | null) {
    return changeDead(`result:${base}`, keysym, (dead) => {
      const at = dead.pairs.findIndex((pair) => pair.base === base);
      if (!result) return { ...dead, pairs: dead.pairs.filter((_, index) => index !== at) };
      const pair = { base, ...result };
      return { ...dead, pairs: at === -1 ? [...dead.pairs, pair] : dead.pairs.with(at, pair) };
    });
  }
  async function addCapitals(dead: DeadKey) {
    const added = capitals(dead.pairs);
    if (added.length) await changeDead("capitals", dead.keysym, (now) => ({ ...now, pairs: [...now.pairs, ...added] }));
    notify({
      title: added.length ? t("keyboards-dead-capitals-added", { count: added.length }) : t("keyboards-dead-capitals-none"),
    });
  }

  return {
    ...document,
    layout,
    altGr,
    levels,
    own,
    letters,
    deadKeys,
    inOrder,
    openDead,
    problems,
    issues,
    selected,
    select,
    level,
    setLevel,
    deadKey,
    showDead,
    placing,
    place,
    latched,
    latch,
    pressed,
    press,
    shape,
    setShape(next: Geometry) {
      setShape(next);
      keepShape(opened.id, next);
    },
    assign,
    setDetail,
    setOptions,
    changeDead,
    addDead,
    removeDead,
    setResult,
    addCapitals,
  };
}

export type LayoutEditor = ReturnType<typeof createLayoutEditor>;
