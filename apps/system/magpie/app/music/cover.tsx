import { createResource, type Accessor, type Style } from "@lantharos/adler";
import { colors, Icon } from "@lantharos/kontur";
import { coverColors } from "../commands.ts";
import { lasting } from "../library/section.ts";
import { song } from "./player.ts";

type Rgb = [number, number, number];

/** The picture of an album, or a note for one without. */
export function Cover({ art, size, style }: { art: Accessor<string | null | undefined>; size: () => number; style?: Style }) {
  return (
    <view
      class="shrink-0 items-center justify-center overflow-hidden bg-raised"
      style={() => ({ ...style, width: size(), height: size() })}
    >
      {() => {
        const src = art();
        if (src) return <image class="size-full" src={src} />;
        return <Icon name="music" size={Math.round(Math.min(96, size() * 0.36))} color={colors.muted} />;
      }}
    </view>
  );
}

const read = lasting(() => createResource(() => song()?.art, coverColors));
/** The colours of the cover that plays, the one that stands out most first. */
export const palette = () => read()() ?? null;

const GREY = { light: 255, dark: 22 };
const hex = (color: Rgb) => "#" + color.map((part) => Math.round(part).toString(16).padStart(2, "0")).join("");

/** A surface with a little of the cover's colour in it, more of it in the dark. */
export function tint(light: number, dark: number, base = GREY) {
  const color = palette()?.[0];
  if (!color) return colors.raised;
  const mixed = (share: number, grey: number) =>
    hex(color.map((part) => grey * (1 - share) + part * 255 * share) as Rgb);
  return { light: mixed(light, base.light), dark: mixed(dark, base.dark) };
}
