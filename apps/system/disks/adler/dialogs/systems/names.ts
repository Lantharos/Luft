import { bytes, t, type PlainMessageId } from "@lantharos/kontur";
import type { OtherSystem, SystemPart, SystemStep } from "../../commands.ts";
import type { Step } from "../ask/steps.tsx";

const meetParts: Partial<Record<string, PlainMessageId>> = {
  Luft: "disks-system-part-meet-try",
  "Moving box": "disks-system-part-meet-box",
  "LUFT-START": "disks-system-part-meet-startup",
};

export const shortName = ({ kind, name }: OtherSystem) => (kind === "windows" ? "Windows" : name);

function partName(system: OtherSystem, { role, label }: SystemPart) {
  if (role === "reserved") return t("disks-system-part-reserved");
  if (role === "recovery") return t("disks-system-part-recovery");
  if (role === "meet") {
    const known = meetParts[label];
    return known ? t(known) : label;
  }
  const name = shortName(system);
  return label && label !== name ? t("disks-system-part-labelled", { system: name, label }) : name;
}

function startupName(system: OtherSystem) {
  const [entry] = system.startups.flatMap(({ entries }) => entries);
  const usual = system.kind === "windows" ? "Windows Boot Manager" : system.name;
  return t("disks-system-startup-files", { name: entry ?? usual });
}

export const keyOf = (step: SystemStep) => (step.kind === "partition" ? step.block : step.kind);

/** What goes with a system, in the order it’s removed: what starts it, then the partitions with its own last. */
export function whatGoes(system: OtherSystem): (Step & { key: string })[] {
  const parts = system.parts.toSorted((a, b) => Number(a.role === "system") - Number(b.role === "system"));
  return [
    { key: "startup", icon: "power", label: startupName(system) },
    ...parts.map((part) => ({
      key: part.block,
      icon: "hard-drive" as const,
      label: partName(system, part),
      value: bytes(part.size),
    })),
  ];
}
