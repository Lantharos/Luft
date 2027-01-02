import { t } from "@lantharos/kontur";
import type { Devices } from "../monitor/types.ts";
import { battery } from "./battery.tsx";
import { drive } from "./drive.tsx";
import { graphics } from "./graphics.tsx";
import { memory } from "./memory.tsx";
import { network } from "./network.tsx";
import { processor } from "./processor.tsx";
import type { Resource } from "./resource.ts";

/** Numbers parts that would otherwise go by the same name. */
function numbered(all: Resource[]) {
  const seen = new Map<string, number>();
  const shared = new Set(
    all.map(({ title }) => title).filter((title, index, titles) => titles.indexOf(title) !== index),
  );
  return all.map((resource) => {
    if (!shared.has(resource.title)) return resource;
    const number = (seen.get(resource.title) ?? 0) + 1;
    seen.set(resource.title, number);
    return { ...resource, title: t("barometer-numbered", { name: resource.title, number }) };
  });
}

export function resourcesOf({ cpu, gpus, drives, networks, batteries }: Devices, showVirtual: boolean): Resource[] {
  const real = <T extends { virtual: boolean }>(all: T[]) => all.filter((one) => showVirtual || !one.virtual);
  return numbered([
    processor(cpu),
    memory(),
    ...gpus.map(graphics),
    ...real(drives).map(drive),
    ...real(networks).map(network),
    ...batteries.map((info) => battery(info, batteries.length > 1)),
  ]);
}
