import { t, type MenuItem } from "@luft/kontur";
import { openSettings } from "./dialogs/settings.tsx";
import { askDelete, askName } from "./dialogs/ask.tsx";
import { change, enterMachine, goHome, open, openSnapshots } from "./state.ts";
import type { Machine } from "./types.ts";

function rest(machine: Machine, state: "asleep" | "off") {
  if (open()?.id === machine.id) goHome();
  change(machine.id, { state });
}

/** Starting, stopping and everything in between. */
export function powerMenu(machine: Machine): MenuItem[][] {
  const { id, state } = machine;
  if (state === "off") return [[{ label: t("terrarium-start"), run: () => enterMachine(machine) }]];
  if (state === "asleep")
    return [
      [
        { label: t("terrarium-wake"), run: () => enterMachine(machine) },
        { label: t("terrarium-turn-off-asleep"), run: () => rest(machine, "off") },
      ],
    ];
  const paused = state === "paused";
  return [
    [
      { label: t("terrarium-sleep"), run: () => rest(machine, "asleep") },
      {
        label: t(paused ? "terrarium-resume" : "terrarium-pause"),
        run: () => change(id, { state: paused ? "running" : "paused" }),
      },
    ],
    [
      { label: t("terrarium-restart"), run: () => {} },
      { label: t("terrarium-shut-down"), run: () => rest(machine, "off") },
      { label: t("terrarium-force-off"), run: () => rest(machine, "off") },
    ],
  ];
}

/** What’s worth doing to a machine without opening it. */
export function restMenu(machine: Machine): MenuItem[][] {
  if (machine.state === "preparing") return [];
  if (machine.state === "off" || machine.state === "asleep") return powerMenu(machine);
  return [
    [
      { label: t("terrarium-sleep"), run: () => rest(machine, "asleep") },
      { label: t("terrarium-shut-down"), run: () => rest(machine, "off") },
    ],
  ];
}

export function machineMenu(machine: Machine): MenuItem[][] {
  const showing = open()?.id === machine.id;
  return [
    [
      ...(showing ? [{ label: t("terrarium-pop-out"), icon: "picture-in-picture-2", run: () => {} }] : []),
      ...(!showing && !machine.accelerated
        ? [{ label: t("terrarium-snapshots-open"), icon: "camera", run: () => openSnapshots(machine) }]
        : []),
      { label: t("terrarium-settings"), icon: "settings", run: () => openSettings(machine.id) },
    ],
    [
      { label: t("terrarium-rename"), icon: "pencil", run: () => askName(machine, "rename") },
      { label: t("terrarium-fork"), icon: "copy-plus", run: () => askName(machine, "fork") },
    ],
    [{ label: t("terrarium-delete"), icon: "trash-2", destructive: true, run: () => askDelete(machine) }],
  ];
}
