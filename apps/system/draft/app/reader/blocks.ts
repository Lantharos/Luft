import { createEffect, createSignal } from "@lantharos/adler";
import { readMarkdown, type Block } from "../commands.ts";
import { parentOf } from "../names.ts";
import type { Open } from "../workspace/tabs.ts";

/** A block with what is right above it, which decides how far apart they are. */
export interface Placed {
  key: number;
  block: Block;
  above: "nothing" | "item" | "other";
  written: string;
}

let keys = 0;

/** Keeps the blocks around what was changed, so only that is drawn again. */
function merge(known: Placed[], blocks: Block[]): Placed[] {
  const kindAt = (index: number) => {
    const before = blocks[index - 1];
    if (!before) return "nothing" as const;
    return before !== "rule" && before.item ? ("item" as const) : ("other" as const);
  };
  const next = blocks.map((block, index) => {
    const above = kindAt(index);
    return { block, above, written: above + JSON.stringify(block) };
  });
  const most = Math.min(known.length, next.length);
  let start = 0;
  while (start < most && known[start]!.written === next[start]!.written) start++;
  let end = 0;
  while (end < most - start && known.at(-1 - end)!.written === next.at(-1 - end)!.written) end++;
  return [
    ...known.slice(0, start),
    ...next.slice(start, next.length - end).map((placed) => ({ ...placed, key: ++keys })),
    ...known.slice(known.length - end),
  ];
}

/** What a Markdown document reads as, one reading at a time however fast someone types. */
export function createReading({ document, file }: Open) {
  const [blocks, setBlocks] = createSignal<Placed[]>([]);
  let reading = false;
  let stale = false;
  const read = async () => {
    stale = true;
    if (reading) return;
    reading = true;
    while (stale) {
      stale = false;
      const path = file().path;
      const found = await readMarkdown(document.id, path && parentOf(path));
      setBlocks((known) => merge(known, found));
    }
    reading = false;
  };
  createEffect(() => {
    document.state().revision;
    file().path;
    void read();
  });
  return blocks;
}
