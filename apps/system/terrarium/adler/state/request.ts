import { createEffect, createSignal, feed, post, untrack } from "@lantharos/adler";
import type { ToastMessage } from "@lantharos/kontur";

interface Answer {
  ticket: number;
  value: unknown;
  error: string | null;
}

/** Runs once for every thing that happens on a topic. */
export function onTold<T>(topic: string, run: (told: T) => void) {
  const told = feed<T>(topic);
  createEffect(() => {
    const now = told();
    if (now !== undefined) untrack(() => run(now));
  });
}

const waiting = new Map<number, { done: (value: never) => void; fail: (error: Error) => void }>();
let last = 0;

onTold<Answer>("terrarium.answer", ({ ticket, value, error }) => {
  const asked = waiting.get(ticket);
  waiting.delete(ticket);
  if (error === null) asked?.done(value as never);
  else asked?.fail(new Error(error));
});

export function ask<T = null>(kind: string, given: object = {}) {
  const ticket = ++last;
  return new Promise<T>((done, fail) => {
    waiting.set(ticket, { done, fail });
    post("terrarium.request", { ticket, kind, ...given });
  });
}

export const [notice, notify] = createSignal<ToastMessage | null>(null);
export const complain = (error: unknown) => notify({ title: (error as Error).message, icon: "triangle-alert" });

/** Asks for something whose outcome shows by itself, and says so only when it doesn’t work. */
export const attempt = (kind: string, given: object) => void ask(kind, given).catch(complain);
