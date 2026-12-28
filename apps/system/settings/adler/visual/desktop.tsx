import { app, createMemo, createSignal, type Child } from "@lantharos/adler";
import { colors, Icon, t } from "@luft/porcelain";
import {
  BUILT_IN_ELEMENTS,
  EDGES,
  completeArrangement,
  parseArrangement,
  isVerticalEdge,
  layBars,
  idOf,
  presentIn,
  edgesIn,
  smallestSize,
  type Edge,
  type Bars,
  type StoredArrangement,
} from "../../../../../packages/web/taskbar/src/index";
import { read } from "../controls";
export function currentWallpaper() {
  const suffix = read("interface.color-scheme") === "prefer-dark" ? "-dark" : "";
  return read<string>("background.picture-uri" + suffix) || null;
}

export const arrangement = () =>
  completeArrangement(parseArrangement(read<StoredArrangement>("luft.taskbar-arrangement")), BUILT_IN_ELEMENTS);
export const bars = () =>
  Object.fromEntries(
    EDGES.map((edge) => [
      edge,
      {
        shape: read(edge + ".shape"),
        look: read(edge + ".look"),
        size: read(edge + ".size"),
        autoHide: read(edge + ".auto-hide"),
      },
    ]),
  ) as Bars;
export function Desktop({ open, compact, children }: { open?: () => void; compact?: boolean; children?: Child }) {
  const path = createMemo(currentWallpaper);
  const [screen, setScreen] = createSignal({ width: 0, height: 0 });
  const icons = createMemo(() =>
    !compact && read<boolean>("luft.taskbar-show-pinned")
      ? read<string[]>("luft.favorite-apps")
          .slice(0, 6)
          .map((id) => app(id))
          .filter((info) => info.file && info.icon)
          .map((info) => info.icon)
      : [],
  );
  return (
    <view
      class="relative items-center justify-center bg-raised rounded-[14px] overflow-hidden group"
      style={{ grow: 1.35, width: 0 }}
      onClick={open}
      accessibility={open ? { role: "button", label: t("settings-page-wallpaper") } : undefined}
    >
      {() =>
        path() ? (
          <image
            class="absolute inset-0 w-full h-full rounded-[14px]"
            style={open ? { groupHover: { opacity: 0.9 } } : undefined}
            src={path()!}
            fit="cover"
          />
        ) : (
          <Icon name="image" size={42} color={colors.muted} />
        )
      }
      {children}
      {!compact && (
        <view class="absolute inset-0" onLayout={(width, height) => setScreen({ width, height })}>
          {() => {
            if (!screen().width || !read("luft.taskbar-shown")) return;
            const shown = presentIn(arrangement(), (el) => el !== "gust" || read<boolean>("luft.taskbar-gust-button"));
            const settings = bars();
            const lengths: Record<string, number> = { gust: 18, dock: icons().length * 19, tray: 13, status: 26, clock: 16 };
            const frames = edgesIn(shown).map((edge) => {
              const { shape, size } = settings[edge];
              return {
                edge,
                shape,
                thickness: Math.max(smallestSize(shown, edge), size) / 2,
                margin: shape === "bar" ? 0 : 5,
                hides: false,
                inset: 5,
              };
            });
            const sizes = shown.map((island) => ({
              id: idOf(island),
              spot: island.spot,
              length: island.elements.reduce((n, el) => n + (lengths[el] ?? 12), 8),
            }));
            const { bands, islands } = layBars(sizes, frames, screen());
            const background = (edge: Edge) => {
              const look = settings[edge].look;
              return look === "accent"
                ? colors.accent
                : look === "solid"
                  ? colors.toolbar
                  : look === "transparent"
                    ? "#00000000"
                    : colors.glass;
            };
            return (
              <>
                {bands.map(({ edge, x, y, width, height }) => (
                  <view
                    class="absolute"
                    style={{
                      x,
                      y,
                      width,
                      height,
                      background: background(edge),
                      radius: settings[edge].shape === "bar" ? 0 : 7,
                    }}
                  />
                ))}
                {islands.map(({ edge, id, x, y, width, height }) => {
                  const vertical = isVerticalEdge(edge);
                  const elements = shown.find((i) => idOf(i) === id)!.elements;
                  const size = Math.min(16, (vertical ? width : height) - 5);
                  return (
                    <view
                      class="absolute items-center justify-center rounded-[7px] gap-1"
                      style={{
                        x,
                        y,
                        width,
                        height,
                        direction: vertical ? "column" : "row",
                        background: settings[edge].shape === "separate" ? background(edge) : undefined,
                      }}
                    >
                      {elements.map((el) =>
                        el === "dock" ? (
                          icons().map((src) => <image src={src} style={{ width: size, height: size }} />)
                        ) : el === "status" ? (
                          [<Icon name="wifi" size={10} />, <Icon name="volume-2" size={10} />]
                        ) : (
                          <Icon
                            name={
                              el === "gust" ? "layout-grid" : el === "clock" ? "clock" : el === "tray" ? "chevron-up" : "puzzle"
                            }
                            size={Math.min(12, size)}
                          />
                        ),
                      )}
                    </view>
                  );
                })}
              </>
            );
          }}
        </view>
      )}
    </view>
  );
}
