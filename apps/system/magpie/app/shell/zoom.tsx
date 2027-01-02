import { createMemo, windowFullscreen } from "@lantharos/adler";
import { colors, enter, IconButton, percent, t } from "@lantharos/kontur";
import { DOCK, FLOATS } from "./dock.tsx";
import { controls } from "./fullscreen.ts";
import { pointed } from "./stage.tsx";

/** How near the bottom the pointer has to be. */
const NEAR = 96;
const EDGE = 14;

/** Something that can be zoomed in on. */
export interface Zoomable {
  /** How large it is, where 1 is its own size. */
  level: () => number;
  /** Whether someone chose how large it is. */
  zoomed: () => boolean;
  /** Whether it can't get any smaller. */
  smallest: () => boolean;
  zoomIn: () => void;
  zoomOut: () => void;
  /** Goes between its own size and the one that fits. */
  toggle: () => void;
}

/** How large what's open is, while someone zooms in on it or has the pointer near the bottom. */
export function Zoom({ zoom, docked = () => false }: { zoom: Zoomable; docked?: () => boolean }) {
  const { zoomed, smallest, zoomIn, zoomOut, toggle } = zoom;
  const shown = createMemo(() => controls() && (zoomed() || (pointed()?.bottom ?? NEAR) < NEAR));
  const level = () => percent(Math.round(zoom.level() * 100) / 100);
  return (
    <view
      class="absolute justify-center"
      style={() => ({ inset: [null, 120, EDGE + (docked() && windowFullscreen() ? DOCK + FLOATS : 0), 120] })}
    >
      {() =>
        shown() && (
          <view
            class="items-center rounded-full p-1"
            style={{
              ...enter(0, 6, 1, 160),
              background: colors.popup,
              boxShadow: { y: 3, blur: 14, color: "#00000040" },
            }}
            onClick={() => {}}
          >
            <IconButton icon="minus" size={16} label={t("magpie-zoom-out")} disabled={smallest} onClick={zoomOut} />
            <view
              class="h-[33px] items-center justify-center rounded-full text-body font-medium tabular-nums hover:bg-hover"
              style={{ minWidth: 58 }}
              accessibility={() => ({
                role: "button",
                label: t(zoomed() ? "magpie-zoom-fit" : "magpie-zoom-actual-size"),
                value: level(),
              })}
              onClick={() => toggle()}
            >
              {level}
            </view>
            <IconButton icon="plus" size={16} label={t("magpie-zoom-in")} onClick={zoomIn} />
          </view>
        )
      }
    </view>
  );
}
