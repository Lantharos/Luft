import { createSignal, createTask, untrack } from "@lantharos/adler";
import { notify } from "@lantharos/kontur";
import { image, onImageFailed } from "../commands.ts";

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

/** Does something right away. */
export const run = (key: string, work: () => Promise<unknown>) => void during(key, work);

/** Work a dialog does one at a time, which stays open until it’s done and says what went wrong. */
export function createJob<Values extends unknown[]>(key: string, work: (...values: Values) => Promise<unknown>) {
  const { run, busy, error } = createTask((...values: Values) => during(key, () => work(...values)));
  return {
    busy,
    problem: () => error()?.message ?? "",
    run: (...values: Values) => {
      if (!untrack(busy)) void run(...values);
    },
  };
}
/** Several things a dialog does, one at a time. */
export const createActions = (key: string) => createJob(key, (work: () => Promise<unknown>) => work());
export type Actions = ReturnType<typeof createActions>;
export type Job = Pick<ReturnType<typeof createJob>, "busy" | "problem">;

onImageFailed((title) => notify({ title, icon: "triangle-alert" }));
export const imaging = () => image()?.finished === false;

export const working = () => running().length > 0 || imaging();
/** Whether all there is to wait for is a disk image, which can be stopped. */
export const stoppable = () => imaging() && running().every((key) => key === image()!.block);
