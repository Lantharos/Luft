import type { Child } from "@lantharos/adler";
import type { IconName } from "@lantharos/kontur";
import type { Tick } from "../monitor/types.ts";
import type { Fact } from "./parts/facts.tsx";
import type { HistoryProps } from "./parts/history.tsx";

/** A part of the computer with a page of its own. */
export interface Resource {
  id: string;
  title: string;
  icon: IconName;
  /** How it’s doing, short enough for the sidebar. */
  summary: (tick: Tick) => string;
  history: Omit<HistoryProps, "label">;
  page: () => Child;
  facts: () => Fact[];
}
