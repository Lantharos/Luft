import { colors } from "@luft/kontur";
import { segmentKey } from "../format.ts";
import type { Drive, Segment } from "../state/types.ts";

const tones = [colors.accent, colors.tertiary, colors.secondary];

/** Each partition has its own colour, the largest the accent. */
export function toneOf(drive: Drive, segment: Segment) {
  const volumes = drive.segments.filter((part) => part.kind === "volume").sort((a, b) => b.size - a.size);
  const index = volumes.findIndex((part) => segmentKey(part) === segmentKey(segment));
  return index < 0 ? undefined : tones[index % tones.length];
}
