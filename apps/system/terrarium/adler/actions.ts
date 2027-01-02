import { post } from "@lantharos/adler/shell";
import { t, type MenuGroups, type MenuItem } from "@lantharos/kontur";
import { askDelete, askFork, askRename, askTurnOff } from "./dialogs/ask.tsx";
import { openSettings } from "./dialogs/settings.tsx";
import { isOn, isResting } from "./state/machines.ts";
import { alone, enterMachine, leave, open, openSnapshots } from "./state/open.ts";
import { attempt } from "./state/request.ts";
import type { Machine } from "./types.ts";

/** Starting, stopping and everything in between. */
export function powerMenu(machine: Machine): MenuItem[][] {
  const { id, state, graphics } = machine;
  const force = { label: t("terrarium-force-off"), onClick: () => attempt("stop", { id, force: true }) };
  if (state === "preparing" || state === "saving") return [];
  if (state === "starting" || state === "stopping") return [[force]];
  if (state === "off") return [[{ label: t("terrarium-start"), onClick: () => enterMachine(machine) }]];
  if (state === "asleep")
    return [
      [
        { label: t("terrarium-wake"), onClick: () => enterMachine(machine) },
        { label: t("terrarium-turn-off-asleep"), onClick: () => askTurnOff(machine) },
      ],
    ];
  const paused = state === "paused";
  const keep = [
    { label: t("terrarium-sleep"), onClick: () => attempt("sleep", { id }) },
    {
      label: t(paused ? "terrarium-resume" : "terrarium-pause"),
      onClick: () => attempt(paused ? "resume" : "pause", { id }),
    },
  ];
  return [
    ...(graphics === "accelerated" ? [] : [keep]),
    [
      { label: t("terrarium-restart"), onClick: () => attempt("restart", { id }) },
      { label: t("terrarium-shut-down"), onClick: () => attempt("stop", { id, force: false }) },
      force,
    ],
  ];
}

/** What’s worth doing to a machine without opening it. */
export function restMenu(machine: Machine): MenuItem[][] {
  const { id, state, graphics } = machine;
  if (state !== "running" && state !== "paused") return powerMenu(machine);
  return [
    [
      ...(graphics === "accelerated" ? [] : [{ label: t("terrarium-sleep"), onClick: () => attempt("sleep", { id }) }]),
      { label: t("terrarium-shut-down"), onClick: () => attempt("stop", { id, force: false }) },
    ],
  ];
}

function popOut({ id, name }: Machine) {
  leave();
  post("activate:terrarium.popOut", { id, name });
}

export function machineMenu(machine: Machine): MenuGroups {
  const { state, graphics } = machine;
  const showing = open()?.id === machine.id;
  const settled = isOn(state) || isResting(state);
  return [
    [
      showing &&
        !alone() &&
        isOn(state) && {
          label: t("terrarium-pop-out"),
          icon: "picture-in-picture-2",
          onClick: () => popOut(machine),
        },
      !showing &&
        settled &&
        graphics !== "accelerated" && {
          label: t("terrarium-snapshots-open"),
          icon: "camera",
          onClick: () => openSnapshots(machine),
        },
      { label: t("terrarium-settings"), icon: "settings", onClick: () => openSettings(machine.id) },
    ],
    [
      { label: t("terrarium-rename"), icon: "pencil", onClick: () => askRename(machine) },
      settled && { label: t("terrarium-fork"), icon: "copy-plus", onClick: () => askFork(machine) },
    ],
    [{ label: t("terrarium-delete"), icon: "trash-2", destructive: true, onClick: () => askDelete(machine) }],
  ];
}
