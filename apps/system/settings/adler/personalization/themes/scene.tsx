import { createMemo, createSignal } from "@lantharos/adler";
import { colors } from "@lantharos/kontur";
import {
  BUILT_IN_ELEMENTS,
  completeArrangement,
  DEFAULT_ARRANGEMENT,
  DEFAULT_BAR,
  EDGES,
  parseArrangement,
  type Bars,
  type Box,
  type StoredArrangement,
} from "@luft/taskbar";
import type { Theme } from "../../commands";
import { SampleWindows } from "../appearance/windows";
import { layTaskbar, SCREEN_WIDTH } from "../taskbar/miniature";
import { DESKTOP, KESTREL } from "./selection";

const RATIO = 16 / 9;

function accentOf({ settings, wallpaperAccent }: Theme) {
  const own = settings[KESTREL];
  if (own?.accent === "white") return "#ffffff";
  if (own?.accent === "custom") return String(own["accent-color"]);
  return wallpaperAccent ?? colors.accent;
}

/** The desktop as a theme would make it. */
export function Scene({ theme }: { theme: Theme }) {
  const [width, resize] = createSignal(0);
  const height = createMemo(() => Math.round(width() / RATIO));
  const settings = theme.settings[KESTREL];
  const dark = theme.settings[DESKTOP]?.["color-scheme"] === "prefer-dark";
  const background = dark ? (settings?.["pure-black"] ? "#000000" : "#1c1c1a") : "#fbfbf9";
  const rounded = settings?.["rounded-window-corners"] !== false;
  const accent = accentOf(theme);
  const stored = settings?.["taskbar-arrangement"] as StoredArrangement | undefined;
  const arrangement = completeArrangement(stored ? parseArrangement(stored) : DEFAULT_ARRANGEMENT, BUILT_IN_ELEMENTS);
  const bars = Object.fromEntries(
    EDGES.map((edge) => [edge, { ...DEFAULT_BAR, ...theme.settings[KESTREL + ".taskbar." + edge] }]),
  ) as Bars;
  const layout = layTaskbar({ arrangement, bars, shown: true, gust: true }, SCREEN_WIDTH / RATIO);
  return (
    <view class="w-full rounded-small overflow-hidden bg-recess" style={() => ({ height: height() })} onLayout={resize}>
      {theme.wallpaper && (
        <image class="absolute inset-0 w-full h-full rounded-small" src={theme.wallpaper} fit="cover" />
      )}
      {() => (
        <SampleWindows
          width={width()}
          height={height()}
          dark={dark}
          background={background}
          rounded={rounded}
          accent={accent}
        />
      )}
      {() => {
        const scale = width() / SCREEN_WIDTH;
        const box = ({ x, y, width, height }: Box) => ({
          x: x * scale,
          y: y * scale,
          width: width * scale,
          height: height * scale,
        });
        return layout.map((bar) => {
          const paint = bar.look === "accent" ? accent : bar.look === "transparent" ? undefined : background;
          const radius = rounded ? (8 + bar.pad) * scale : 0;
          const mark = Math.max(1, bar.button * scale * 0.62);
          return (
            <>
              {bar.band && (
                <view
                  class="absolute"
                  style={{ ...box(bar.band), background: paint, radius: bar.shape === "bar" ? 0 : radius }}
                />
              )}
              {bar.islands.map((island) => (
                <view
                  class="absolute items-center justify-evenly"
                  style={{
                    ...box(island.box),
                    direction: bar.vertical ? "column" : "row",
                    background: bar.band ? undefined : paint,
                    radius,
                  }}
                >
                  {island.elements.map((element) =>
                    Array.from({ length: element === "dock" ? (bar.vertical ? 3 : 5) : 1 }, (_, index) => (
                      <view
                        style={{
                          width: element === "clock" && !bar.vertical ? mark * 2 : mark,
                          height: mark,
                          radius: rounded ? mark * 0.3 : 0,
                          background: element === "dock" && index === 0 ? accent : dark ? "#ffffff8a" : "#11111173",
                        }}
                      />
                    )),
                  )}
                </view>
              ))}
            </>
          );
        });
      }}
    </view>
  );
}
