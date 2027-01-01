import { untrack } from "@lantharos/adler";
import { drive } from "../state/drives.ts";
import { ask } from "../state/request.ts";
import type { Step } from "./model.ts";
import { base, freeze, steps } from "./plan.ts";

function request(step: Step, block: string, table: string) {
  const { kind } = step;
  if (kind === "delete") return { kind, block };
  if (kind === "place") return { kind, block, offset: step.offset, size: step.size };
  if (kind === "format") return { kind, block, filesystem: step.filesystem, label: step.label };
  if (kind === "change") {
    const { type = null, name = null, flags = null, label = null } = step;
    return { kind, block, partitionType: type, name, flags, label };
  }
  const { key, type, ...fields } = step;
  return { ...fields, table, partitionType: type };
}

/** Carries out the plan one change after another. The map shows the plan for as long as it takes. */
export async function carryOut(reached: (index: number) => void) {
  const planned = untrack(steps);
  const table = untrack(drive)!.block;
  const blocks = new Map(untrack(base)!.parts.map(({ key }) => [key, key]));
  const thaw = freeze();
  try {
    for (const [index, step] of planned.entries()) {
      reached(index);
      const given = request(step, blocks.get(step.key) ?? "", table);
      const block = await ask<string | null>("partitions", "step", { step: given });
      if (block) blocks.set(step.key, block);
    }
  } finally {
    thaw();
  }
}
