import { createMemo, createSignal } from "@lantharos/adler";
import { t } from "@luft/porcelain";
import {
  EDGES,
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

export function Taskbar() {
  const [side, choose] = createSignal<Edge | null>(null);
  const edges = createMemo(() => edgesIn(arrangement()));
  const current = createMemo(() => (side() && edges().includes(side()!) ? side()! : mainEdge(arrangement())));
  const preset = createMemo(() => presetIn(arrangement(), bars()));
  const presets: PresetName[] = ["classic", "centered", "mac", "two", "side"];
  return (
    <>
      <view class="h-[214px]">
        <Desktop />
      </view>
      <view class="h-4" />
      <view class="flex-col px-1.5">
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
      </view>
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
