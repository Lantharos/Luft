import { t, type MenuGroups, type MenuItem } from "@lantharos/kontur";
import {
  only,
  pauseMachine,
  popOut,
  restartMachine,
  resumeMachine,
  sleepMachine,
  stopMachine,
  type Machine,
} from "./commands.ts";
import { askDelete, askFork, askRename, askTurnOff } from "./dialogs/ask.tsx";
import { openSettings } from "./dialogs/settings.tsx";
import { isOn, isResting } from "./state/machines.ts";
import { enterMachine, leave, open, openSnapshots } from "./state/open.ts";

/** Starting, stopping and everything in between. */
export function powerMenu(machine: Machine): MenuItem[][] {
  const { id, state, graphics } = machine;
  const force = { label: t("terrarium-force-off"), onClick: () => stopMachine(id, true) };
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
    { label: t("terrarium-sleep"), onClick: () => sleepMachine(id) },
    paused
      ? { label: t("terrarium-resume"), onClick: () => resumeMachine(id) }
      : { label: t("terrarium-pause"), onClick: () => pauseMachine(id) },
  ];
  return [
    ...(graphics === "accelerated" ? [] : [keep]),
    [
      { label: t("terrarium-restart"), onClick: () => restartMachine(id) },
      { label: t("terrarium-shut-down"), onClick: () => stopMachine(id, false) },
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
      ...(graphics === "accelerated" ? [] : [{ label: t("terrarium-sleep"), onClick: () => sleepMachine(id) }]),
      { label: t("terrarium-shut-down"), onClick: () => stopMachine(id, false) },
    ],
  ];
}

export function machineMenu(machine: Machine): MenuGroups {
  const { id, name, state, graphics } = machine;
  const showing = open()?.id === id;
  const settled = isOn(state) || isResting(state);
  return [
    [
      showing &&
        !only() &&
        isOn(state) && {
          label: t("terrarium-pop-out"),
          icon: "picture-in-picture-2",
          onClick: () => {
            leave();
            void popOut(id, name);
          },
        },
      !showing &&
        settled &&
        graphics !== "accelerated" && {
          label: t("terrarium-snapshots-open"),
          icon: "camera",
          onClick: () => openSnapshots(machine),
        },
      { label: t("terrarium-settings"), icon: "settings", onClick: () => openSettings(id) },
    ],
    [
      { label: t("terrarium-rename"), icon: "pencil", onClick: () => askRename(machine) },
      settled && { label: t("terrarium-fork"), icon: "copy-plus", onClick: () => askFork(machine) },
    ],
    [{ label: t("terrarium-delete"), icon: "trash-2", destructive: true, onClick: () => askDelete(machine) }],
  ];
}
