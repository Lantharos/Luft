import { app, createMemo, createSignal } from "@lantharos/adler";
import { colors, Icon, t } from "@luft/porcelain";
import {
  BUILT_IN_ELEMENTS,
  EDGES,
  completeArrangement,
  edgesIn,
  parseArrangement,
  storeArrangement,
  mainEdge,
  moveBar,
  presetLayout,
  presetIn,
  smallestSize,
  isVerticalEdge,
  layBars,
  idOf,
  presentIn,
  type Bars,
  type Edge,
  type Layout,
  type PresetName,
  type StoredArrangement,
} from "../../../../../packages/web/taskbar/src/index";
import { adjust, change, Group, heading, segment, read, select, toggle } from "../controls";
import { Desktop } from "../wallpaper";
import { picker } from "./shared";

const arrangement = () =>
  completeArrangement(parseArrangement(read<StoredArrangement>("luft.taskbar-arrangement")), BUILT_IN_ELEMENTS);
const bars = () =>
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
const layout = () => ({ arrangement: arrangement(), bars: bars() });
const save = ({ arrangement, bars }: Layout) => {
  const values: Parameters<typeof change>[0] = { "luft.taskbar-arrangement": storeArrangement(arrangement) };
  for (const edge of EDGES) {
    const { shape, look, size, autoHide } = bars[edge];
    const updates = { shape, look, size, "auto-hide": autoHide };
    for (const [key, value] of Object.entries(updates)) {
      const name = edge + "." + key;
      if (read(name) !== value) values[name] = value;
    }
  }
  change(values);
};

function Preview() {
  const [screen, setScreen] = createSignal({ width: 0, height: 0 });
  const icons = createMemo(() =>
    read<boolean>("luft.taskbar-show-pinned")
      ? read<string[]>("luft.favorite-apps")
          .slice(0, 6)
          .map((id) => app(id).icon)
          .filter(Boolean)
      : [],
  );
  return (
    <view class="relative h-[214px] rounded-[14px] overflow-hidden">
      <Desktop compact />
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
                  style={{ x, y, width, height, background: background(edge), radius: settings[edge].shape === "bar" ? 0 : 7 }}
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
    </view>
  );
}

export function Taskbar() {
  const [side, choose] = createSignal<Edge | null>(null);
  const edges = createMemo(() => edgesIn(arrangement()));
  const current = createMemo(() => (side() && edges().includes(side()!) ? side()! : mainEdge(arrangement())));
  const preset = createMemo(() => presetIn(arrangement(), bars()));
  const presets: PresetName[] = ["classic", "centered", "mac", "two", "side"];
  return (
    <>
      <Preview />
      <view class="h-4" />
      <Group>
        {toggle("luft.taskbar-shown", "settings-taskbar-shown")}
        {picker(
          t("settings-taskbar-presets"),
          presets.map((id) => ({ id, label: t("settings-taskbar-preset-" + id) })),
          preset,
          (next) => {
            choose(null);
            save(presetLayout(next, layout()));
          },
        )}
        {() =>
          edges().length > 1 &&
          segment(
            "settings-taskbar-bar",
            current,
            edges().map((edge) => [edge, "settings-taskbar-bar-" + edge]),
            (next) => choose(next as Edge),
          )
        }
        {segment(
          "settings-adler-edge",
          current,
          EDGES.map((edge) => [edge, "settings-taskbar-bar-" + edge]),
          (next) => {
            save(moveBar(layout(), current(), next as Edge));
            choose(next as Edge);
          },
        )}
        {() => {
          const edge = current();
          return [
            select(edge + ".shape", "settings-taskbar-shape", ["bar", "floating", "separate"]),
            picker(
              t("settings-taskbar-look"),
              ["glass", "solid", "transparent", "accent", "gradient"].map((id) => ({
                id,
                label: t("settings-taskbar-look-" + id),
              })),
              () => read<string>(edge + ".look"),
              (look) => change({ [edge + ".look"]: look }),
            ),
            adjust(edge + ".size", "settings-taskbar-size", smallestSize(arrangement(), edge), 56, 2, (size) =>
              t("settings-taskbar-size-pixels", { size }),
            ),
            select(edge + ".auto-hide", "settings-taskbar-auto-hide", ["never", "windows", "always"], "settings-taskbar-hide"),
          ];
        }}
      </Group>
      {heading("settings-page-windows")}
      <Group>
        {toggle("luft.taskbar-show-pinned", "settings-taskbar-show-pinned")}
        {toggle("luft.taskbar-badges", "settings-taskbar-badges")}
        {toggle("luft.taskbar-displays", "settings-taskbar-every-display", "all", "primary")}
        {toggle("luft.taskbar-windows-per-display", "settings-taskbar-per-display")}
        {toggle("luft.taskbar-windows-per-workspace", "settings-taskbar-per-workspace")}
      </Group>
    </>
  );
}
