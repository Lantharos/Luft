import { createMemo, type Accessor } from "@lantharos/adler";
import { feed, post } from "@lantharos/adler/shell";

export interface Command {
  text: string;
  /** When it started, and how long it took once it’s done, in milliseconds. */
  started: number;
  took: number | null;
}

interface Status {
  title: string;
  directory: string | null;
  running: boolean;
  /** How much is done out of one, or less than nothing for a program that doesn’t say. */
  progress: number | null;
  takesMouse: boolean;
  bracketed: boolean;
  blinks: boolean;
  /** Empty when there is too much to look for. */
  selected: string | null;
  link: string | null;
  /** Which match is the current one, and out of how many. */
  found: [current: number, count: number] | null;
  scroll: [top: number, shown: number, total: number];
  failed: number[];
  pinned: Command | null;
  alert: "done" | "failed" | null;
  bells: number;
  ended: boolean;
  error: string | null;
}

export interface Launch {
  directory: string | null;
  command: string[] | null;
}

const statuses = feed<Record<number, Status>>("terminal.sessions");

/** One part of what a terminal says about itself, which only changes when that part does. */
export function status<Part extends keyof Status>(id: number, part: Part): Accessor<Status[Part] | undefined> {
  const text = createMemo(() => JSON.stringify(statuses()?.[id]?.[part]));
  return createMemo(() => {
    const json = text();
    return json === undefined ? undefined : JSON.parse(json);
  });
}

/** The terminals whose shell is gone. */
export const ended = () =>
  Object.entries(statuses() ?? {})
    .filter(([, status]) => status.ended)
    .map(([id]) => Number(id));

export function request(id: number, kind: string, rest: object = {}) {
  post("terminal.request", { id, kind, ...rest });
}
