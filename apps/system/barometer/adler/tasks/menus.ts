import { copyText } from "@lantharos/adler";
import { t, type MenuItem } from "@luft/kontur";
import { settings } from "../monitor/settings.ts";
import { kill, open, signal } from "./actions.tsx";
import { all, toggleColumn } from "./columns.ts";
import { openAppPriority, openPriority } from "./priority.tsx";
import { backgroundApp, finish, openDetailsOf, taskOf } from "./targets.ts";
import type { Line } from "./tree.ts";

export function taskMenu(line: Line): MenuItem[][] {
  const task = taskOf(line);
  if (!task || line.kind === "group") return [];
  const process = line.kind === "process" ? line.process : null;
  const app = backgroundApp(line);
  const paused = line.kind === "process" ? line.process.state === "T" : line.entry.paused;
  const about: MenuItem[] = [];
  if (line.kind === "process" || line.entry.main !== null)
    about.push({ label: t("barometer-menu-details"), icon: "info", run: () => openDetailsOf(line) });
  if (process)
    about.push({
      label: t("barometer-menu-copy-command"),
      icon: "copy",
      run: () => copyText(process.command || process.name),
    });
  about.push({
    label: t("barometer-menu-priority"),
    icon: "gauge",
    run: () =>
      line.kind === "process" ? openPriority(task, line.process.nice) : openAppPriority(task, line.entry.main),
  });
  return [
    app ? [{ label: t("barometer-open"), icon: "external-link", run: () => open(app) }] : [],
    about,
    [
      paused
        ? { label: t("barometer-menu-resume"), icon: "media-playback-start", run: () => signal(task, "continue") }
        : { label: t("barometer-menu-pause"), icon: "media-playback-pause", run: () => signal(task, "stop") },
      { label: t(app ? "barometer-stop" : "barometer-menu-end"), icon: "x", run: () => finish(line) },
      { label: t("barometer-force-quit"), icon: "circle-x", destructive: true, run: () => kill(task) },
    ],
  ].filter((group) => group.length);
}

export const columnsMenu = (): MenuItem[][] => [
  all.map(({ id, label }) => ({
    label,
    checked: settings().columns.includes(id),
    run: () => toggleColumn(id),
  })),
];
