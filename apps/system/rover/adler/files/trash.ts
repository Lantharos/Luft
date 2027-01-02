import { createEffect, createMemo, createSignal, untrack, type Accessor } from "@lantharos/adler";
import type { Entry } from "../commands.ts";

/** Each drive has its own trash. Shows one of them, starting with the first that holds something. */
export function trashes(trash: Accessor<boolean>, entries: Accessor<Entry[] | undefined>) {
  const stores = createMemo(() => {
    const stores = new Map<string, Entry[]>();
    for (const entry of (trash() && entries()) || []) {
      const root = entry.trash?.root ?? "trash:///";
      const items = stores.get(root);
      if (items) items.push(entry);
      else stores.set(root, [entry]);
    }
    return stores;
  });
  const [chosen, chooseTrash] = createSignal<string | null>(null);
  createEffect(() => {
    if (!trash()) chooseTrash(null);
    else if (entries() && untrack(chosen) === null) chooseTrash([...stores().keys()].sort()[0] ?? "");
  });
  const trashRoot = () => chosen() ?? "";
  const trashRoots = createMemo(() => (trash() ? [...new Set(["", trashRoot(), ...stores().keys()])].sort() : []));
  const trashItems = createMemo(() => stores().get(trashRoot()) ?? []);
  return { trashRoot, trashRoots, trashItems, chooseTrash };
}
