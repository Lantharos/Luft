import { createMemo, createSignal } from "@lantharos/adler";
import { colors, enter, IconButton, percent, t } from "@lantharos/kontur";
import { controls } from "../shell/fullscreen.ts";
import type { Viewport } from "./viewport.ts";

/** How near the bottom the pointer has to be. */
const NEAR = 96;

/** How far the photo is zoomed in, for as long as it is, or while the pointer is near the bottom. */
export function Zoom({ viewport }: { viewport: Viewport }) {
  const { scale, zoomed, zoomIn, zoomOut, toggle } = viewport;
  const [near, approach] = createSignal(false);
  const [height, resize] = createSignal(0);
  const shown = createMemo(() => controls() && (zoomed() || near()));
  const level = () => percent(Math.round(scale() * 100) / 100);
  return (
    <view
      class="absolute justify-center items-end"
      style={{ inset: [null, 120, 14, 120], height: NEAR }}
      onLayout={(_, height) => resize(height)}
      onHover={approach}
      onMove={(_, y) => approach(y > height() - NEAR)}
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
            <IconButton icon="minus" size={16} label={t("magpie-zoom-out")} disabled={() => !zoomed()} onClick={zoomOut} />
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
