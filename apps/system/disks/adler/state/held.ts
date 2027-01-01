import { createSignal } from "@lantharos/adler";

/** Where a partition starts, which stays the same when others on its drive come and go. */
export interface Place {
  table: string;
  offset: number;
}

interface Held extends Place {
  uuid: string;
  size: number;
}

/** The partition someone copied. */
export const [held, hold] = createSignal<Held | null>(null);
