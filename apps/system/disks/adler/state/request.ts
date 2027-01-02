import { createEffect } from "@lantharos/adler";
import { feed, post } from "@lantharos/adler/shell";

type About = "drives" | "volumes" | "encryption" | "images" | "partitions" | "systems" | "space";

interface Answer {
  ticket: number;
  value: unknown;
  error: string | null;
}

/** What someone’s own answer comes back as when they decline to give a password. */
const CANCELLED = "cancelled";

const waiting = new Map<number, { done: (value: never) => void; fail: (error: Error) => void }>();
let last = 0;

const answer = feed<Answer>("disks.answer");
createEffect(() => {
  const arrived = answer();
  if (!arrived) return;
  const { ticket, value, error } = arrived;
  const asked = waiting.get(ticket);
  waiting.delete(ticket);
  if (error === null) asked?.done(value as never);
  else asked?.fail(new Error(error));
});

function send<T>(topic: string, about: About, kind: string, given: object) {
  const ticket = ++last;
  return new Promise<T>((done, fail) => {
    waiting.set(ticket, { done, fail });
    post(topic, { ticket, about, kind, ...given });
  });
}

export const ask = <T = null,>(about: About, kind: string, given: object = {}) =>
  send<T>("disks.request", about, kind, given);

/** Asks for something that another app’s window opens for. */
export const askToOpen = (about: About, kind: string, given: object) =>
  send<null>("activate:disks.request", about, kind, given);

export const cancelled = (error: unknown) => (error as Error).message === CANCELLED;

/** What to say about what went wrong, which is nothing when someone just changed their mind. */
export const reasonFor = (error: unknown) => (cancelled(error) ? "" : (error as Error).message);
