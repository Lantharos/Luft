import { createMemo, createSignal } from "@lantharos/adler";
import { segmentKey } from "../format.ts";
import { drives as sample, systems as others } from "./sample.ts";
import type { Drive, Segment, Volume } from "./types.ts";

export const [drives] = createSignal<Drive[]>(sample);
export const [systems] = createSignal(others);

const [chosen, choose] = createSignal<string | null>(null);
export const drive = createMemo(() => drives().find(({ id }) => id === chosen()) ?? drives()[0]);

const [picked, pick] = createSignal<string | null>(null);
/** The part of the drive that’s looked at. It starts on the largest. */
export const segment = createMemo(() => {
  const { segments } = drive()!;
  const found = segments.find((part) => segmentKey(part) === picked());
  const volumes = segments.filter((part) => part.kind === "volume");
  return found ?? (volumes.length ? volumes : segments).reduce((most, part) => (part.size > most.size ? part : most));
});

export function openDrive(id: string) {
  choose(id);
  pick(null);
}
export const openSegment = (part: Segment) => pick(segmentKey(part));

const [space, showSpace] = createSignal<Volume | null>(null);
const [editing, edit] = createSignal(false);
export { edit, editing, showSpace, space };
