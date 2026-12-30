import { batch, createMemo, createSignal, untrack, type Accessor } from "@lantharos/adler";

interface Options<T> {
  multiple?: boolean;
  /** Whether an item can be selected, on its own or as one of several. */
  allows?: (item: T, several: boolean) => boolean;
}

/** Which items of a list are selected, and where the keyboard is among them. */
export function createSelection<T, K>(
  items: Accessor<readonly T[]>,
  by: (item: T) => K,
  { multiple = true, allows = () => true }: Options<T> = {},
) {
  const [marked, mark] = createSignal<ReadonlySet<K>>(new Set());
  const [lead, setLead] = createSignal<K | null>(null);
  const [target, aim] = createSignal<{ key: K } | null>(null);
  let anchor: K | null = null;

  const places = createMemo(() => new Map(items().map((item, index) => [by(item), index])));
  const keys = createMemo<ReadonlySet<K>>(() => {
    const here = places();
    const all = marked();
    return [...all].every((key) => here.has(key)) ? all : new Set([...all].filter((key) => here.has(key)));
  });
  const place = (key: K | null) => (key === null ? -1 : (places().get(key) ?? -1));
  const index = createMemo(() => place(lead()));
  const selected = createMemo(() => {
    const all = items();
    return [...keys()].map((key) => all[place(key)]!);
  });

  function set(wanted: K[], at: K | null, from = at) {
    const all = untrack(items);
    const next = wanted.filter((key) => {
      const item = all[untrack(() => place(key))];
      return item === undefined || allows(item, wanted.length > 1);
    });
    if (wanted.length && !next.length) return;
    batch(() => {
      mark(new Set(next));
      setLead(() => at);
      anchor = from;
    });
  }
  function select(key: K | null) {
    set(key === null ? [] : [key], key);
    if (key !== null) aim({ key });
  }
  function toggle(key: K) {
    if (!multiple) return select(key);
    const next = new Set(untrack(keys));
    if (!next.delete(key)) next.add(key);
    set([...next], key);
  }
  /** Selects everything between where the selection began and this item. */
  function extend(key: K) {
    const from = untrack(() => place(anchor));
    if (!multiple || from === -1) return select(key);
    const to = untrack(() => place(key));
    const range = untrack(items).slice(Math.min(from, to), Math.max(from, to) + 1);
    set(range.map(by), key, anchor);
    aim({ key });
  }
  /** Selects these without scrolling to them. */
  const choose = (next: K[]) => set(next, next.at(-1) ?? null, next[0] ?? null);
  const selectAll = () => {
    if (multiple) set(untrack(items).map(by), untrack(lead), anchor);
  };

  return {
    by,
    multiple,
    keys,
    /** What was last selected, including items that have gone since. */
    marked,
    index,
    target,
    items: selected,
    has: (key: K) => keys().has(key),
    select,
    toggle,
    extend,
    choose,
    selectAll,
    clear: () => select(null),
  };
}

export type Selection<T, K> = ReturnType<typeof createSelection<T, K>>;
