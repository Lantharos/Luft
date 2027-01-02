import { copyText } from "@lantharos/adler";
import { t, type MenuGroups, type MenuItem } from "@lantharos/kontur";
import { settings } from "../monitor/settings.ts";
import { kill, open, signal } from "./actions.tsx";
import { all, toggleColumn } from "./columns.ts";
import { openAppPriority, openPriority } from "./priority.tsx";
import { backgroundApp, finish, openDetailsOf, taskOf } from "./targets.ts";
import type { Line } from "./tree.ts";

export function taskMenu(line: Line): MenuGroups {
  const task = taskOf(line);
  if (!task || line.kind === "group") return [];
  const process = line.kind === "process" ? line.process : null;
  const app = backgroundApp(line);
  const paused = line.kind === "process" ? line.process.state === "T" : line.entry.paused;
  const detailed = line.kind === "process" || line.entry.main !== null;
  return [
    [!!app && { label: t("barometer-open"), icon: "external-link", onClick: () => open(app) }],
    [
      detailed && { label: t("barometer-menu-details"), icon: "info", onClick: () => openDetailsOf(line) },
      process && {
        label: t("barometer-menu-copy-command"),
        icon: "copy",
        onClick: () => copyText(process.command || process.name),
      },
      {
        label: t("barometer-menu-priority"),
        icon: "gauge",
        onClick: () =>
          line.kind === "process" ? openPriority(task, line.process.nice) : openAppPriority(task, line.entry.main),
      },
    ],
    [
      paused
        ? { label: t("barometer-menu-resume"), icon: "media-playback-start", onClick: () => signal(task, "continue") }
        : { label: t("barometer-menu-pause"), icon: "media-playback-pause", onClick: () => signal(task, "stop") },
      { label: t(app ? "barometer-stop" : "barometer-menu-end"), icon: "x", onClick: () => finish(line) },
      { label: t("barometer-force-quit"), icon: "circle-x", destructive: true, onClick: () => kill(task) },
    ],
  ];
}

export const columnsMenu = (): MenuItem[][] => [
  all.map(({ id, label }) => ({
    label,
    checked: settings().columns.includes(id),
    onClick: () => toggleColumn(id),
  })),
];
