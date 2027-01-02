import { createMemo, createSignal } from "@lantharos/adler";
import { colors } from "@lantharos/kontur";
import type { TilingMode, TilingLayout } from "../../commands";
import { read } from "../../shared/settings";
import { Backdrop } from "../wallpaper/current";
import { GAPS } from "./options";

const SCREEN = 1440;

type Frame = [number, number, number, number];

function frames(mode: TilingMode, layout: TilingLayout, g: number): Frame[] {
  if (mode === "off")
    return [
      [110, 90, 620, 430],
      [560, 230, 660, 440],
      [260, 400, 520, 330],
    ];
  const height = 852 - 2 * g;
  if (mode === "scrolling") {
    const side = (SCREEN - g) / 2 - g;
    const width = ((SCREEN - g) * 2) / 3 - g;
    const focus = (SCREEN - width) / 2;
    return [
      [focus - g - side, g, side, height],
      [focus, g, width, height],
      [focus + width + g, g, side, height],
    ];
  }
  const width = SCREEN - 3 * g;
  if (layout === "master") {
    const main = width * 0.55;
    const row = (height - 2 * g) / 3;
    return [[g, g, main, height], ...[0, 1, 2].map<Frame>((i) => [2 * g + main, g + i * (row + g), width - main, row])];
  }
  const half = width / 2,
    top = (height - g) / 2,
    right = 2 * g + half,
    quarter = (half - g) / 2;
  return [
    [g, g, half, height],
    [right, g, half, top],
    [right, top + 2 * g, quarter, top],
    [right + quarter + g, top + 2 * g, quarter, top],
  ];
}

/** Windows on a small display, arranged the way a mode would. */
export function Miniature({ mode, layout }: { mode: TilingMode; layout?: TilingLayout }) {
  const [width, resize] = createSignal(0);
  const gap = createMemo(() => GAPS.find(({ value }) => value === read("luft.tiling-gaps"))!.pixels);
  const boxes = createMemo(() => frames(mode, layout ?? read("luft.tiling-layout"), gap()));
  return (
    <view
      class="w-full bg-recess rounded-small overflow-hidden"
      style={() => ({ height: (width() * 900) / SCREEN })}
      onLayout={resize}
    >
      <Backdrop />
      {(mode === "tiling" ? [0, 2, 3, 1] : [0, 2, 1]).map((index) => (
        <view
          class="absolute overflow-hidden"
          style={() => {
            const [x, y, w, h] = boxes()[index]!;
            const scale = width() / SCREEN;
            const square = mode !== "off" && !gap();
            return {
              x: x * scale,
              y: y * scale,
              width: w * scale,
              height: h * scale,
              radius: square ? 0 : 6,
              background: colors.popup,
              opacity: 0.92,
              boxShadow: square ? undefined : { y: 6, blur: 18, color: "#00000024" },
              settle: "smooth",
            };
          }}
        >
          <view class="w-full bg-raised" style={{ height: "14%", maxHeight: 18 }} />
        </view>
      ))}
      <view class="absolute bottom-0 w-full bg-popup opacity-70" style={() => ({ height: width() / 30 })} />
    </view>
  );
}
