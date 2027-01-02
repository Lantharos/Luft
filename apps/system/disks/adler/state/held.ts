import { createSignal } from "@lantharos/adler";
import type { Place } from "../commands.ts";

interface Held extends Place {
  uuid: string;
  size: number;
}

/** The partition someone copied. */
export const [held, hold] = createSignal<Held | null>(null);
