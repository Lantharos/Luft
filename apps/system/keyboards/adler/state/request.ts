import { createEffect } from "@lantharos/adler";
import { feed, post } from "@lantharos/adler/shell";

type About = "characters" | "layouts" | "methods" | "typing";

interface Answer {
  ticket: number;
  value: unknown;
  error: string | null;
}

const waiting = new Map<number, { done: (value: never) => void; fail: (error: Error) => void }>();
let last = 0;

const answer = feed<Answer>("keyboards.answer");
createEffect(() => {
  const arrived = answer();
  if (!arrived) return;
  const { ticket, value, error } = arrived;
  const asked = waiting.get(ticket);
  waiting.delete(ticket);
  if (error === null) asked?.done(value as never);
  else asked?.fail(new Error(error));
});

export function ask<T = null>(about: About, kind: string, given: object = {}) {
  const ticket = ++last;
  return new Promise<T>((done, fail) => {
    waiting.set(ticket, { done, fail });
    post("keyboards.request", { ticket, about, kind, ...given });
  });
}
