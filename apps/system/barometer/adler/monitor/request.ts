import { createEffect } from "@lantharos/adler";
import { feed, post } from "@lantharos/adler/shell";
import type { Details, Signal } from "./types.ts";

/** An app by its key, or single processes. */
export type Target = { app: string } | { processes: { pid: number; started: number }[] };

type Request =
  | { kind: "signal"; target: Target; signal: Signal }
  | { kind: "stop"; app: string }
  | { kind: "priority"; target: Target; nice: number }
  | { kind: "open"; app: string }
  | { kind: "details"; pid: number };

export interface Answer {
  id: number;
  error: string | null;
  details: Details | null;
}

const waiting = new Map<number, (answer: Answer) => void>();
let last = 0;

const answer = feed<Answer>("barometer.answer");
createEffect(() => {
  const arrived = answer();
  if (!arrived) return;
  waiting.get(arrived.id)?.(arrived);
  waiting.delete(arrived.id);
});

export function request(asked: Request, then: (answer: Answer) => void) {
  const id = ++last;
  waiting.set(id, then);
  post(asked.kind === "open" ? "activate:barometer.request" : "barometer.request", { id, ...asked });
}
