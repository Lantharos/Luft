import type { Host, Machine } from "./types.ts";

const SCREENS =
  "/tmp/claude-1000/-var-home-kristof-dev-lantharos-luft/725d8bf8-c726-44b9-b766-e21c793884e2/scratchpad/vm/";
const screen = (name: string) => SCREENS + name + ".png";

const free = { memory: null, reserved: false, processors: null };
const plain = { disk: { used: 11.2, size: 64 }, account: true, limits: free, fresh: false, seamless: false, accelerated: false, snapshots: [] };

export const host: Host = { processors: 16, memory: 32 };

export const sample: Machine[] = [
  {
    ...plain,
    id: "nightly",
    name: "Luft Nightly",
    kind: "luft",
    state: "running",
    picture: screen("desktop-fit"),
    usage: { processors: 0.14, memory: 3.4 },
    disk: { used: 18.4, size: 64 },
    snapshots: [
      { id: "1", name: "First start", picture: screen("login") },
      { id: "2", name: "Light mode", picture: screen("desktop-light-fit") },
      { id: "3", name: "Before update", picture: screen("gust-panel") },
    ],
  },
  {
    ...plain,
    id: "windows",
    name: "Windows 11",
    kind: "windows",
    state: "running",
    picture: screen("windows-fit"),
    usage: { processors: 0.22, memory: 6.1 },
    seamless: true,
    snapshots: [{ id: "1", name: "Clean install", picture: screen("windows-fit") }],
  },
  {
    ...plain,
    id: "stable",
    name: "Luft Stable",
    kind: "luft",
    state: "asleep",
    picture: screen("desktop-light-fit"),
    usage: { processors: 0, memory: 0 },
  },
  {
    ...plain,
    id: "debian",
    name: "Debian",
    kind: "disc",
    state: "off",
    picture: "",
    account: false,
    usage: { processors: 0, memory: 0 },
  },
  {
    ...plain,
    id: "check",
    name: "Nightly 65 check",
    kind: "luft",
    state: "running",
    picture: screen("agent"),
    agent: "Claude Code",
    activity: "bun run check",
    usage: { processors: 0.4, memory: 2.2 },
  },
  {
    ...plain,
    id: "installer",
    name: "Installer test",
    kind: "luft",
    state: "preparing",
    picture: "",
    agent: "Claude Code",
    preparing: 0.62,
    usage: { processors: 0.3, memory: 1.5 },
  },
];
