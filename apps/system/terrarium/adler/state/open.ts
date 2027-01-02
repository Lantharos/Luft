import {
  after,
  batch,
  createEffect,
  createMemo,
  createSignal,
  keep,
  requestClose,
  restored,
  untrack,
  windowShown,
} from "@lantharos/adler";
import { dialogOpen } from "@lantharos/kontur";
import {
  loadSnapshots,
  machines,
  onEnded,
  only,
  resumeMachine,
  screen,
  showScreen,
  startMachine,
  watch,
  type Machine,
  type Shown,
} from "../commands.ts";
import { isOn, isResting, machineOf } from "./machines.ts";

const [openId, setOpenId] = createSignal(restored<string>() ?? null);
keep(openId);
export const open = createMemo(() => machineOf(only() ?? openId()));

export const [showsSnapshots, showSnapshots] = createSignal(false);
/** Whether the machine has the keyboard and pointer. */
export const [inside, setInside] = createSignal(false);
/** A machine that was asked to start and hasn’t yet. */
const [waking, setWaking] = createSignal<string | null>(null);

/** Goes back to the machines, or closes the window of a single one. */
export function leave() {
  if (only()) return requestClose();
  batch(() => {
    setInside(false);
    showSnapshots(false);
    setOpenId(null);
  });
}

export async function start({ id, state }: Machine) {
  setWaking(id);
  try {
    await (state === "paused" ? resumeMachine(id) : startMachine(id));
  } finally {
    setWaking(null);
  }
}

/** Shows a machine, and starts or wakes it if it isn’t running. */
export function enterMachine(machine: Machine) {
  if (machine.state === "preparing") return;
  if (isResting(machine.state) || machine.state === "paused") void start(machine);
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
createEffect(() => void showScreen(shown()));

const finished = createMemo(() => {
  const machine = open();
  if (!machine) return !!only() && !!machines();
  return isResting(machine.state) && !isWaking(machine) && !showsSnapshots();
});
createEffect(() => finished() && untrack(leave));

/** The screen also ends when another window takes it, while the machine runs on. */
const AGAIN_WITHIN = 500;
onEnded(() => {
  const id = shown();
  after(AGAIN_WITHIN, () => id && shown() === id && !screen() && leave());
});

const watching = createMemo(() => windowShown() && (!open() || showsSnapshots() || dialogOpen()));
createEffect(() => void watch(watching()));

const pictures = createMemo(() => {
  const machine = showsSnapshots() ? open() : null;
  const wanted: Shown = { machine: machine?.id ?? "", snapshots: machine?.snapshots.map(({ id }) => id) ?? [] };
  return JSON.stringify(wanted);
});
createEffect(() => void loadSnapshots(JSON.parse(pictures()) as Shown));
