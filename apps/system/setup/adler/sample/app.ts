import { after, batch, createSignal, every, feed, untrack } from "@lantharos/adler";
import { answer, topics } from "./data.ts";

export type Progress<T> = (value: T) => void;
const launch = feed<string[]>("setup.launch")()!;
if (!launch) throw new Error("again");
export const [phase = "live", opened = "", ...scenario] = launch;
export const is = (name: string) => scenario.includes(name);
const signals: Record<string, ReturnType<typeof createSignal<unknown>>> = {};
const signalOf = (name: string) => (signals[name] ??= createSignal<unknown>(topics(name)));
export const topic = <T>(name: string) => () => signalOf(name)[0]() as T | undefined;
export const change = (name: string, by: (now: any) => unknown) => signalOf(name)[1]((now: unknown) => by(now));
const heard: Record<string, ((value: any) => void)[]> = {};
export const event = <T>(name: string) => (listen: (value: T) => void) => void (heard[name] ??= []).push(listen);
export const emit = (name: string, value: unknown) => heard[name]?.forEach((listen) => listen(value));
export const command = <T>(name: string, args: Record<string, any> = {}) =>
  new Promise<T>((done, fail) => {
    after(QUICK.includes(name) ? 1 : 900, () => {
      try {
        done(answer(name, args) as T);
      } catch (error) {
        fail(error as Error);
      }
    });
  });
const QUICK = ["catalog", "letters", "locate", "configure", "survey", "set_keyboard", "set_zone", "use_language", "fingerprints", "leave_to_owner", "enroll_signing_key"];

export function createTask<A extends unknown[], T>(work: (...args: A) => Promise<T>) {
  const [busy, wait] = createSignal(false);
  const [error, say] = createSignal("");
  const run = (...args: A) => {
    if (untrack(busy)) return Promise.resolve(undefined);
    batch(() => (wait(true), say("")));
    return work(...args).then(
      (value) => (wait(false), value as T | undefined),
      (problem: Error) => batch(() => (wait(false), say(problem.message), undefined)),
    );
  };
  return { run, busy, error };
}
export { after, every };
