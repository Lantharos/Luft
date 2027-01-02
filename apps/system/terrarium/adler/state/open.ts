import {
  after,
  batch,
  createEffect,
  createMemo,
  createSignal,
  onCleanup,
  requestClose,
  untrack,
  windowShown,
} from "@lantharos/adler";
import { feed, post } from "@lantharos/adler/shell";
import { dialogOpen, notifyError } from "@lantharos/kontur";
import type { Machine } from "../types.ts";
import { isOn, isResting, machineOf, machines } from "./machines.ts";
import { ask, onTold } from "./request.ts";

/** The machine this window belongs to, when it isn’t Terrarium’s main one. */
export const alone = feed<string | null>("terrarium.alone");

const [openId, setOpenId] = createSignal(untrack(feed<string | null>("window.restored")) ?? null);
export const open = createMemo(() => machineOf(alone() ?? openId()));

export const [showsSnapshots, showSnapshots] = createSignal(false);
/** Whether the machine has the keyboard and pointer. */
export const [inside, setInside] = createSignal(false);
/** A machine that was asked to start and hasn’t yet. */
const [waking, setWaking] = createSignal<string | null>(null);

/** The size of the machine’s screen in its own pixels, once it’s here. */
export const screen = feed<{ width: number; height: number } | null>("terrarium.screen");

/** Goes back to the machines, or closes the window of a single one. */
export function leave() {
  if (alone()) return requestClose();
  batch(() => {
    setInside(false);
    showSnapshots(false);
    setOpenId(null);
  });
}

export function start({ id, state }: Machine) {
  setWaking(id);
  ask(state === "paused" ? "resume" : "start", { id }).then(
    () => setWaking(null),
    (error) => {
      setWaking(null);
      notifyError(error);
    },
  );
}

/** Shows a machine, and starts or wakes it if it isn’t running. */
export function enterMachine(machine: Machine) {
  if (machine.state === "preparing") return;
  if (isResting(machine.state) || machine.state === "paused") start(machine);
  setOpenId(machine.id);
}

export function openSnapshots({ id }: Machine) {
  batch(() => {
    setOpenId(id);
    showSnapshots(true);
  });
}

export const isWaking = ({ id, state }: Machine) => waking() === id || state === "starting";

const shown = createMemo(() => {
  const machine = open();
  return machine && isOn(machine.state) ? machine.id : null;
});
createEffect(() => post("terrarium.show", shown()));

const finished = createMemo(() => {
  const machine = open();
  if (!machine) return !!alone() && !!machines();
  return isResting(machine.state) && !isWaking(machine) && !showsSnapshots();
});
createEffect(() => finished() && untrack(leave));

/** The screen also ends when another window takes it, while the machine runs on. */
const AGAIN_WITHIN = 500;
onTold("terrarium.ended", () => {
  const id = shown();
  onCleanup(after(AGAIN_WITHIN, () => id && shown() === id && !screen() && leave()));
});

createEffect(() => post("window.keep", openId()));

const watching = createMemo(() => windowShown() && (!open() || showsSnapshots() || dialogOpen()));
createEffect(() => post("terrarium.watch", watching()));

const looked = createMemo(() => {
  const machine = showsSnapshots() ? open() : null;
  return JSON.stringify({ machine: machine?.id ?? "", ids: machine?.snapshots.map(({ id }) => id) ?? [] });
});
createEffect(() => post("terrarium.snapshots", JSON.parse(looked())));
