import { tone, type Color } from "@lantharos/adler";
import { colors } from "@luft/kontur";

const channels = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));

function mixed(color: Color, under: Color, share: number) {
  const [over, base] = [channels(tone(color)), channels(tone(under))];
  const mix = over.map((channel, at) => Math.round(channel * share + base[at]! * (1 - share)));
  return `#${mix.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
}

/** What the picked piece and its controls share, solid so that they join without a seam. */
export const picked = () => mixed(colors.accent, colors.surface, 0.2);
