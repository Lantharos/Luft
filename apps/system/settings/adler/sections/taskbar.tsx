import { createMemo, createSignal } from "@lantharos/adler";
import { colors, t } from "@luft/porcelain";
import {
  EDGES,
  PRESETS,
  edgesIn,
  storeArrangement,
  mainEdge,
  moveBar,
  presetLayout,
  presetIn,
  smallestSize,
  type Edge,
  type Layout,
  type PresetName,
} from "../../../../../packages/web/taskbar/src/index";
import { adjust, change, Group, heading, segment, read, select, toggle } from "../controls";
import { Desktop, arrangement, bars } from "../visual/desktop";
import { sketch, WIDTH, HEIGHT } from "../../src/lib/panels/personalization/appearance/taskbar/sketch";
import { PRESETS as names } from "../../src/lib/panels/personalization/appearance/taskbar/options";
import { picker } from "./shared";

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

function miniature(id: PresetName) {
  const { bands, islands } = sketch(PRESETS[id]);
  return (
    <view class="relative overflow-hidden rounded-md bg-hover" style={{ width: WIDTH, height: HEIGHT, shrink: 0 }}>
      {bands.map(({ x, y, width, height }) => (
        <view class="absolute" style={{ x, y, width, height, background: colors.text, opacity: 0.45 }} />
      ))}
      {islands.map(({ x, y, width, height }) => (
        <view class="absolute" style={{ x, y, width, height, background: colors.text, radius: Math.min(width, height) / 2.5 }} />
      ))}
    </view>
  );
}

export function Taskbar() {
  const [side, choose] = createSignal<Edge | null>(null);
  const edges = createMemo(() => edgesIn(arrangement()));
  const current = createMemo(() => (side() && edges().includes(side()!) ? side()! : mainEdge(arrangement())));
  const preset = createMemo(() => presetIn(arrangement(), bars()));
  return (
    <>
      <view class="h-[214px]">
        <Desktop />
      </view>
      <Group spaced>
        {toggle("luft.taskbar-shown", "settings-taskbar-shown")}
        {picker(
          t("settings-taskbar-presets"),
          names.map(({ value, label }) => ({ id: value, label: t(label) })),
          preset,
          (next) => {
            choose(null);
            save(presetLayout(next, layout()));
          },
          { icon: miniature, height: HEIGHT + 16 },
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
          "settings-edge",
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
