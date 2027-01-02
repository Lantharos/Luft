import { createMemo, untrack } from "@lantharos/adler";
import { feed, post } from "@lantharos/adler/shell";

export interface Sort {
  column: string;
  direction: "ascending" | "descending";
}

export interface Settings {
  interval: number;
  history: number;
  temperature: "celsius" | "fahrenheit";
  animateGraphs: boolean;
  networkBits: boolean;
  normalizeCpu: boolean;
  showVirtual: boolean;
  flat: boolean;
  columns: string[];
  sort: Sort;
}

const received = feed<Settings>("barometer.settings");
export const settings = () => received()!;
export const ready = createMemo(() => !!received());

export function change(patch: Partial<Settings>) {
  post("barometer.settings", { ...untrack(settings), ...patch });
}
