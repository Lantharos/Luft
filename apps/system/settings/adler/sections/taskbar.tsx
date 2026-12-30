import { createMemo, createSignal, textScale, tone } from "@lantharos/adler";
import { colors, Segmented, Slider, t, press } from "@luft/porcelain";
import {
  EDGES,
  LARGEST,
  sizeOf,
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
import { change, Group, heading, read, row, toggle } from "../controls";
import { Desktop, arrangement, bars, currentWallpaper } from "../visual/desktop";
import { sketch, WIDTH, HEIGHT } from "../../src/lib/panels/personalization/appearance/taskbar/sketch";
import {
  AUTO_HIDE,
  LOOKS,
  PRESETS as names,
  SHAPES,
} from "../../src/lib/panels/personalization/appearance/taskbar/options";
import { tile, toggleTile } from "../visual/choices";
import { dropdown } from "../devices/dropdown";
import { paint } from "./taskbar/scene";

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

function miniature(id: PresetName, selected: () => boolean) {
  const { bands, islands } = sketch(PRESETS[id]);
  return (
    <view class="relative overflow-hidden rounded-md bg-recess" style={{ width: WIDTH, height: HEIGHT, shrink: 0 }}>
      {bands.map(({ x, y, width, height }) => (
        <view class="absolute" style={{ x, y, width, height, background: colors.text, opacity: 0.45 }} />
      ))}
      {islands.map(({ x, y, width, height }) => (
        <view
          class="absolute"
          style={() => ({
            x,
            y,
            width,
            height,
            background: selected() ? colors.accent : colors.text,
            radius: Math.min(width, height) / 2.5,
          })}
        />
      ))}
    </view>
  );
}

function Layouts({ reset }: { reset: () => void }) {
  const preset = createMemo(() => presetIn(arrangement(), bars()));
  return (
    <view
      class="gap-1 p-1 bg-raised rounded-[16px] flex-wrap"
      accessibility={{ role: "group", label: t("settings-taskbar-presets") }}
    >
      {names.map(({ value, label }) => {
        const active = () => value === preset();
        const title = t(label);
        return (
          <view
            class="grow w-0 flex-col items-center justify-center gap-2 py-3 px-1 rounded-[12px]"
            style={() => ({
              minWidth: 100,
              background: active() ? tone(colors.accent) + "24" : undefined,
              hover: active() ? undefined : { background: colors.hover },
              pressed: press(),
            })}
            onClick={() => {
              reset();
              save(presetLayout(value, layout()));
            }}
            accessibility={() => ({ role: "button", label: title, checked: active() })}
          >
            {miniature(value, active)}
            <view class="text-[13px] text-center" style={() => ({ color: active() ? colors.accent : colors.text })}>
              {title}
            </view>
          </view>
        );
      })}
    </view>
  );
}

function Looks({ edge }: { edge: Edge }) {
  const wallpaper = createMemo(currentWallpaper);
  const look = () => read<string>(edge + ".look");
  const [hover, point] = createSignal<string | null>(null);
  return row(
    t("settings-taskbar-look"),
    <view class="items-center gap-2">
      <view class="text-sm text-muted mr-1">{() => t("settings-taskbar-look-" + (hover() ?? look()))}</view>
      {LOOKS.map(({ value, label }) => {
        const selected = () => value === look();
        return (
          <view
            class="size-9 rounded-full p-[3px]"
            style={() => ({
              borderWidth: 2,
              borderColor: selected() ? colors.accent : hover() === value ? colors.muted : "#00000000",
              pressed: press(),
            })}
            onClick={() => change({ [edge + ".look"]: value })}
            onHover={(inside) => point(inside ? value : null)}
            accessibility={() => ({ role: "button", label: t(label), checked: selected() })}
          >
            <view class="grow overflow-hidden rounded-full bg-recess">
              {() =>
                wallpaper() && (
                  <image class="absolute inset-0 w-full h-full rounded-full" src={wallpaper()!} fit="cover" />
                )
              }
              <view class="absolute inset-0 rounded-full" style={paint(value, "bottom")} />
            </view>
          </view>
        );
      })}
    </view>,
  );
}

function Size({ edge }: { edge: Edge }) {
  const label = t("settings-taskbar-size");
  const pixels = (size: number) => t("settings-taskbar-size-pixels", { size });
  const size = () => sizeOf(bars(), arrangement(), edge);
  const min = createMemo(() => smallestSize(arrangement(), edge));
  return row(
    label,
    <view class="items-center gap-3" style={{ width: 320, maxWidth: "72%" }}>
      {() => (
        <Slider
          label={label}
          min={min()}
          max={LARGEST}
          step={1}
          current={size}
          apply={(value) => change({ [edge + ".size"]: value })}
          format={pixels}
        />
      )}
      <view class="w-[55px] justify-end text-sm text-muted tabular-nums">{() => pixels(size())}</view>
    </view>,
  );
}

export function Taskbar() {
  const [width, resize] = createSignal(718);
  const narrow = createMemo(() => width() < 450 * textScale());
  function choice<T extends string>(
    id: string,
    options: { value: T; label: string }[],
    current: () => T,
    choose: (next: T) => void,
  ) {
    const label = t(id);
    const items = options.map(({ value, label }) => ({ id: value, label: t(label) }));
    return row(label, () =>
      narrow() ? (
        dropdown(label, items, current, choose)
      ) : (
        <Segmented
          label={label}
          options={items.map(({ id, label }) => [id, label] as const)}
          current={current}
          choose={choose}
        />
      ),
    );
  }
  const positions = (edges: Edge[]) => edges.map((value) => ({ value, label: "settings-taskbar-bar-" + value }));
  const shown = createMemo(() => read<boolean>("luft.taskbar-shown"));
  const [side, choose] = createSignal<Edge | null>(null);
  const edges = createMemo(() => edgesIn(arrangement()));
  const current = createMemo(() => (side() && edges().includes(side()!) ? side()! : mainEdge(arrangement())));
  return (
    <>
      <view class="h-[238px]" onLayout={resize}>
        <Desktop editor={{ select: choose, save }} />
      </view>
      {() =>
        shown() && (
          <>
            {heading("settings-taskbar-presets")}
            <Layouts reset={() => choose(null)} />
            <Group spaced>
              {() => edges().length > 1 && choice("settings-taskbar-bar", positions(edges()), current, choose)}
              {choice("settings-edge", positions(EDGES), current, (next) => {
                save(moveBar(layout(), current(), next));
                choose(next);
              })}
              {() => {
                const edge = current();
                return [
                  choice(
                    "settings-taskbar-shape",
                    SHAPES,
                    () => read<string>(edge + ".shape"),
                    (value) => change({ [edge + ".shape"]: value }),
                  ),
                  () =>
                    narrow() ? (
                      choice(
                        "settings-taskbar-look",
                        LOOKS,
                        () => read<string>(edge + ".look"),
                        (value) => change({ [edge + ".look"]: value }),
                      )
                    ) : (
                      <Looks edge={edge} />
                    ),
                  <Size edge={edge} />,
                  choice(
                    "settings-taskbar-auto-hide",
                    AUTO_HIDE,
                    () => read<string>(edge + ".auto-hide"),
                    (value) => change({ [edge + ".auto-hide"]: value }),
                  ),
                ];
              }}
            </Group>
          </>
        )
      }
      <Group spaced>{toggle("luft.taskbar-shown", "settings-taskbar-shown")}</Group>
      {() => shown() && <TaskbarWindows />}
    </>
  );
}

function TaskbarWindows() {
  return (
    <>
      {heading("settings-page-windows")}
      <view class="gap-3 flex-wrap">
        {tile("luft.taskbar-show-pinned", "settings-taskbar-show-pinned", "bookmark")}
        {tile("luft.taskbar-badges", "settings-taskbar-badges", "bell")}
        {tile("luft.taskbar-windows-per-workspace", "settings-taskbar-per-workspace", "layers")}
      </view>
      {heading("settings-page-display")}
      <view class="gap-3 flex-wrap">
        {toggleTile(
          "settings-taskbar-every-display",
          "monitor",
          () => read("luft.taskbar-displays") === "all",
          (enabled) => change({ "luft.taskbar-displays": enabled ? "all" : "primary" }),
        )}
        {() =>
          read("luft.taskbar-displays") === "all" &&
          tile("luft.taskbar-windows-per-display", "settings-taskbar-per-display", "app-window")
        }
      </view>
    </>
  );
}
