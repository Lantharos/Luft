import { createSignal } from "@lantharos/adler";
import type { Wait } from "./types.ts";

export const [waits, setWaits] = createSignal<Wait[]>([]);
