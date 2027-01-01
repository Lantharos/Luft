import { createMemo, createSignal } from "@lantharos/adler";
import { drives } from "../../state/sample.ts";

const GB = 1e9;
/** What Luft needs, and what Windows keeps free for itself. */
const SMALLEST = 40 * GB;

export const [picked, pick] = createSignal(drives[0]!.id);
export const [whole, setWhole] = createSignal(false);
const [share, setShare] = createSignal(400 * GB);

export const drive = createMemo(() => drives.find(({ id }) => id === picked())!);
export const erasing = createMemo(() => whole() || !drive().windows);
export const luft = createMemo(() => (erasing() ? drive().size : share()));

/** Gives Luft this much of a drive it shares. */
export function resize(size: number) {
  const { windows, size: all } = drive();
  setShare(Math.round(Math.min(all - windows!.used - SMALLEST, Math.max(SMALLEST, size)) / GB) * GB);
}
