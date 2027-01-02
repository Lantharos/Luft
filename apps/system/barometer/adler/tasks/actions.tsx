import { after, createSignal } from "@lantharos/adler";
import { ConfirmDialog, openDialog, t, type ToastMessage } from "@lantharos/kontur";
import { request, type Target } from "../monitor/request.ts";
import { entryOf, processOf } from "../monitor/tasks.ts";
import type { Signal } from "../monitor/types.ts";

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

export const [notice, notify] = createSignal<ToastMessage | null>(null);
/** Lines of what was asked to quit and may still run. */
export const [stopping, setStopping] = createSignal<ReadonlySet<string>>(new Set());

const runs = (target: Target) =>
  "app" in target
    ? !!entryOf(target.app)
    : target.processes.some(({ pid, started }) => processOf(pid)?.started === started);

/** Shows what went wrong, or goes on when nothing did. */
const unless = (error: string | null, then?: () => void) => (error ? notify({ title: error }) : then?.());

export function signal({ target }: Task, signal: Signal, then?: () => void) {
  request({ kind: "signal", target, signal }, ({ error }) => unless(error, then));
}

export const kill = (task: Task) => signal(task, "kill");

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
      action={t("barometer-force-quit")}
      cancel={t("barometer-stuck-wait")}
      onConfirm={() => {
        kill(task);
        close();
      }}
      onClose={close}
    />
  ));
}

export function end(task: Task) {
  signal(task, "end", () => {
    mark(task.line, true);
    after(GRACE, () => {
      mark(task.line, false);
      if (runs(task.target)) askToForce(task);
    });
  });
}

export function stop(app: string, { line }: Task) {
  mark(line, true);
  request({ kind: "stop", app }, ({ error }) => {
    if (error) mark(line, false);
    unless(error);
  });
  after(QUITTING, () => mark(line, false));
}

export const open = (app: string) => request({ kind: "open", app }, ({ error }) => unless(error));
