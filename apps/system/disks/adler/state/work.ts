import { createEffect, createMemo, createSignal, feed, untrack } from "@lantharos/adler";
import type { ToastMessage } from "@lantharos/kontur";
import { reasonFor } from "./request.ts";
import type { ImageProgress, MoveProgress } from "./types.ts";

export const [notice, notify] = createSignal<ToastMessage | null>(null);

const [running, setRunning] = createSignal<string[]>([]);
/** Whether something is being done to a drive or partition. */
export const busy = (key: string) => running().includes(key);

/** Keeps the window open and `key` busy for as long as the work lasts. */
export async function during<T>(key: string, work: () => Promise<T>) {
  setRunning((all) => [...all, key]);
  try {
    return await work();
  } finally {
    setRunning((all) => all.toSpliced(all.indexOf(key), 1));
  }
}

function complain(error: unknown) {
  const title = reasonFor(error);
  if (title) notify({ title, icon: "triangle-alert" });
}

/** Does something right away, and says so when it fails. */
export const run = (key: string, work: () => Promise<unknown>) => void during(key, work).catch(complain);

/** Work a dialog does, which stays open until it’s done and says what went wrong. */
export function createJob(key: string) {
  const [working, begin] = createSignal(false);
  const [problem, explain] = createSignal("");
  const attempt = async (work: () => Promise<unknown>) => {
    if (untrack(working)) return;
    explain("");
    begin(true);
    try {
      await during(key, work);
    } catch (error) {
      explain(reasonFor(error));
    } finally {
      begin(false);
    }
  };
  return { working, problem, explain, attempt };
}
export type Job = ReturnType<typeof createJob>;

const reported = feed<ImageProgress>("disks.image");
const [dismissed, dismiss] = createSignal<ImageProgress | null>(null);
/** The disk image that’s being saved or written, or was until just now. */
export const image = createMemo(() => {
  const progress = reported();
  return progress && progress !== dismissed() ? progress : null;
});
createEffect(() => {
  const progress = reported();
  if (!progress?.error) return;
  notify({ title: progress.error, icon: "triangle-alert" });
  dismiss(progress);
});
export const dismissImage = () => dismiss(untrack(reported) ?? null);
export const imaging = () => !!image() && !image()!.finished;

const moved = feed<MoveProgress>("disks.move");
/** How much of a partition has been copied since now. */
export function followMove() {
  const before = untrack(moved);
  return () => (moved() === before ? null : moved()!);
}

export const working = () => running().length > 0 || imaging();
/** Whether all there is to wait for is a disk image, which can be stopped. */
export const stoppable = () => imaging() && running().every((key) => key === image()!.block);
