import { createEffect, createSignal, feed, onCleanup, post, untrack } from "@lantharos/adler";
import { t } from "@luft/kontur";
import { message } from "./dialogs";

type Reply = { id: number; result: { Ok: unknown } | { Err: string } };
const pending = new Map<number, (reply: Reply["result"]) => void>();
let serial = 0;

/** Hands each reply to the page that asked, and drops the ones a closed page left behind. */
export function useDevices(page: () => string) {
  const response = feed<Reply>("settings.device.result");
  createEffect(() => {
    page();
    pending.clear();
  });
  createEffect(() => {
    const reply = response();
    if (!reply) return;
    const deliver = pending.get(reply.id);
    pending.delete(reply.id);
    if (deliver) untrack(() => deliver(reply.result));
  });
}

export function run<T = unknown>(
  op: string,
  data?: unknown,
  success?: (value: T) => void,
  finish?: () => void,
  failure?: (error: string) => void,
) {
  const id = ++serial;
  pending.set(id, (result) => {
    finish?.();
    if ("Err" in result) return failure ? failure(result.Err) : message(t("settings-change-failed"), result.Err);
    success?.(result.Ok as T);
  });
  if (op === "shortcut") post("settings.shortcut", { id, command: data });
  else post("settings.device", { id, command: { op, data } });
}

/** Runs one thing at a time, and forgets the answer once whoever asked is gone. */
export function createTask() {
  const [busy, set] = createSignal(false);
  let gone = false;
  onCleanup(() => (gone = true));
  function start<T = unknown>(op: string, data?: unknown, success?: (value: T) => void, failure?: (error: string) => void) {
    set(true);
    run<T>(
      op,
      data,
      (value) => {
        if (!gone) success?.(value);
      },
      () => set(false),
      failure,
    );
  }
  return { busy, start };
}
