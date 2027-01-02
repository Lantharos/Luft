import { after, createSignal } from "@lantharos/adler";
import { ConfirmDialog, openDialog, t } from "@lantharos/kontur";
import * as system from "../commands.ts";
import type { Target } from "../commands.ts";
import { entryOf, processOf } from "../monitor/tasks.ts";

/** How long something gets to close before Barometer offers to force it. */
const GRACE = 4000;
/** How long an app that was told to quit gets before it’s ended. */
const QUITTING = 6000;

/** Something that can be ended, and what people know it as. */
export interface Task {
  /** Its line in the list. */
  line: string;
  name: string;
  target: Target;
}

/** Lines of what was asked to quit and may still run. */
export const [stopping, setStopping] = createSignal<ReadonlySet<string>>(new Set());

const runs = (target: Target) =>
  target.app === undefined
    ? target.processes.some(({ pid, started }) => processOf(pid)?.started === started)
    : !!entryOf(target.app);

export const kill = ({ target }: Task) => void system.signal(target, "kill");
export const pause = ({ target }: Task) => void system.signal(target, "stop");
export const resume = ({ target }: Task) => void system.signal(target, "continue");

function mark(line: string, asked: boolean) {
  setStopping((all) => {
    const next = new Set(all);
    if (asked) next.add(line);
    else next.delete(line);
    return next;
  });
}

function askToForce(task: Task) {
  openDialog((close) => (
    <ConfirmDialog
      title={t("barometer-stuck-title", { name: task.name })}
      detail={t("barometer-stuck-description")}
      confirm={t("barometer-force-quit")}
      cancel={t("barometer-stuck-wait")}
      onConfirm={() => {
        kill(task);
        close();
      }}
      onClose={close}
    />
  ));
}

export async function end(task: Task) {
  await system.signal(task.target, "end");
  mark(task.line, true);
  after(GRACE, () => {
    mark(task.line, false);
    if (runs(task.target)) askToForce(task);
  });
}

/** Tells an app without a window to quit. */
export async function stop(app: string, { line }: Task) {
  mark(line, true);
  after(QUITTING, () => mark(line, false));
  try {
    await system.stop(app);
  } catch (error) {
    mark(line, false);
    throw error;
  }
}
