import { untrack } from "@lantharos/adler";
import { drive, openSegment, segment } from "../state/drives.ts";
import type { Copied } from "../state/copied.ts";
import { held, hold, type Place } from "../state/held.ts";
import { ask } from "../state/request.ts";
import type { Step } from "./model.ts";
import { base, freeze, steps } from "./plan.ts";

type Passphrases = Map<string, string | null>;

function request(step: Step, at: Place, from: (source: Copied) => Place, passphrases: Passphrases) {
  const { kind } = step;
  const { table } = at;
  if (kind === "delete") return { kind, at };
  if (kind === "place") {
    return { kind, at, offset: step.offset, size: step.size, passphrase: passphrases.get(step.key) ?? null };
  }
  if (kind === "format") return { kind, at, filesystem: step.filesystem, label: step.label };
  if (kind === "change") {
    const { type = null, name = null, flags = null, label = null } = step;
    return { kind, at, partitionType: type, name, flags, label };
  }
  const { key, type, source, ...fields } = step;
  const made = { ...fields, table, partitionType: type };
  return source ? { ...made, kind: "copy", source: from(source) } : made;
}

/**
 * Carries out the plan one change after another. The map shows the plan for as long as it takes.
 * Nothing’s done when a passphrase is wrong, and the partition it’s for is returned.
 */
export async function carryOut(passphrases: Passphrases, reached: (index: number) => void) {
  const planned = untrack(steps);
  const table = untrack(drive)!.block;
  const { parts } = untrack(base)!;
  const offsets = new Map(parts.map(({ key, offset }) => [key, offset]));
  const placed = (key: string) => ({ table, offset: offsets.get(key) ?? 0 });
  const from = ({ block, place }: Copied) => (place.table === table ? placed(block) : place);
  const kept = parts.find(({ offset }) => untrack(held)?.table === table && untrack(held)!.offset === offset);
  const thaw = freeze();
  const sources = planned.flatMap((step) => (step.kind === "create" && step.source ? [step.source.block] : []));
  const moves = planned.some(
    (step) => step.kind === "place" && parts.some(({ key, offset }) => key === step.key && offset !== step.offset),
  );
  try {
    const wrong = await ask<string | null>("partitions", "begin", {
      blocks: [table, ...sources],
      copies: moves || sources.length > 0,
      encrypted: [...passphrases].map(([block, passphrase]) => ({ block, passphrase })),
    });
    if (wrong) return wrong;
    for (const [index, step] of planned.entries()) {
      reached(index);
      const given = request(step, placed(step.key), from, passphrases);
      const offset = await ask<number | null>("partitions", "step", { step: given });
      if (offset !== null) offsets.set(step.key, offset);
    }
    return null;
  } finally {
    const shown = untrack(segment) ?? "";
    const block = await ask<string | null>("partitions", "end", { shown: offsets.has(shown) ? placed(shown) : null });
    if (kept) hold({ ...untrack(held)!, ...placed(kept.key) });
    thaw();
    if (block) openSegment(block);
  }
}
