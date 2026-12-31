import { every } from "@lantharos/adler";
import { arrive, setDevices } from "../monitor.ts";
import { setEntries, setOwners, setProcesses } from "../tasks.ts";
import type { Entry } from "../types.ts";
import { setWaits } from "../waits.ts";
import { advance, apps, createProcesses } from "./processes.ts";
import { devices, tick } from "./system.ts";

const processes = createProcesses(Date.now());
const background = new Set(["com.lantharos.mailman.desktop"]);
const sum = (
  all: typeof processes,
  key: "cpu" | "memory" | "read" | "write" | "readTotal" | "writeTotal" | "gpu" | "vram" | "threads",
) => all.reduce((total, process) => total + process[key], 0);

function list(): Entry[] {
  const known = new Map(apps.map((app) => [app.key, app]));
  return [...Map.groupBy(processes, ({ app }) => app ?? "")].map(([key, all]) => {
    const app = known.get(key) ?? { key, name: key.split("/").at(-1)!.replace(".service", ""), icon: null };
    const desktop = !key.includes(":");
    const windowed = desktop && !background.has(key);
    return {
      ...app,
      icon:
        desktop && key.startsWith("com.lantharos")
          ? `/usr/share/icons/hicolor/scalable/apps/${key.replace(".desktop", ".svg")}`
          : null,
      group: windowed ? "apps" : desktop ? "background" : "system",
      cpu: sum(all, "cpu"),
      memory: sum(all, "memory"),
      read: sum(all, "read"),
      write: sum(all, "write"),
      readTotal: sum(all, "readTotal"),
      writeTotal: sum(all, "writeTotal"),
      gpu: sum(all, "gpu"),
      vram: sum(all, "vram"),
      encoder: 0,
      decoder: 0,
      processes: all.length,
      threads: sum(all, "threads"),
      paused: false,
      responding: key !== "com.spotify.Client.desktop",
      main: all[0]!.pid,
      windows: windowed ? [{ pid: all[0]!.pid, title: app.name, responding: true }] : [],
    };
  });
}

function step() {
  arrive([tick(Date.now(), 1, "all")]);
  advance(processes, 1);
  setEntries(list());
  setProcesses(processes.map((process) => ({ ...process })));
  setWaits(
    list()
      .slice(3, 7)
      .map((app, index) => ({ ...app, share: 24 / (index + 1) })),
  );
}

export function sample() {
  const start = Date.now() - 70_000;
  setDevices(devices);
  setOwners(new Map(apps.map((app) => [app.key, app])));
  arrive(Array.from({ length: 66 }, (_, index) => tick(start + index * 1000, 1, "all")));
  step();
  every(1000, step);
}
