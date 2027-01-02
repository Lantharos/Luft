import { untrack } from "@lantharos/adler";
import { carryOut, partitionAt, type PlanProgress, type PlanStep } from "../commands.ts";
import { drive, openSegment, segment } from "../state/drives.ts";
import { held, hold } from "../state/held.ts";
import type { Step } from "./model.ts";
import { base, freeze, steps } from "./plan.ts";

const planned = (step: Step): PlanStep =>
  step.kind === "create" ? { ...step, source: step.source?.place ?? null } : step;

/**
 * Carries out the plan, with the passphrases that were typed for encrypted partitions. The map shows the plan for as long as
 * it takes, and then the partition that was looked at, wherever that is now.
 */
export async function carryOutPlan(passphrases: Map<string, string | null>, told: (progress: PlanProgress) => void) {
  const table = untrack(drive)!.block;
  const partitions = untrack(base)!.parts.map(({ key, offset }) => ({ key, offset }));
  const offsets = new Map(partitions.map(({ key, offset }) => [key, offset]));
  const copied = untrack(held);
  const kept = copied?.table === table && partitions.find(({ offset }) => offset === copied.offset);
  const encrypted = [...passphrases].map(([key, passphrase]) => ({ key, passphrase }));
  const plan = { table, partitions, encrypted, steps: untrack(steps).map(planned) };
  const thaw = freeze();
  try {
    return await carryOut(plan, (progress) => {
      if (progress.kind === "placed") offsets.set(progress.key, progress.offset);
      told(progress);
    });
  } finally {
    const offset = offsets.get(untrack(segment) ?? "");
    const block = offset === undefined ? null : await partitionAt({ table, offset });
    if (kept) hold({ ...copied, offset: offsets.get(kept.key)! });
    thaw();
    if (block) openSegment(block);
  }
}
