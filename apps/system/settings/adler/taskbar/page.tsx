import { createMemo, createSignal } from "@lantharos/adler";
import { colors, Group, OptionTile, Section, Sections, SelectRow, SliderRow, t, Tiles } from "@luft/kontur";
import {
  EDGES,
  edgesIn,
  LARGEST,
  mainEdge,
  moveBar,
  PRESETS,
  presetIn,
  presetLayout,
  sizeOf,
  smallestSize,
  storeArrangement,
  type Edge,
  type Layout,
  type PresetName,
} from "@luft/taskbar";
import { change, options, read, toggle } from "../shared/controls";
import { arrangement, bars, Desktop } from "./desktop";
import { LookRow } from "./looks";
import { AUTO_HIDE, PRESETS as presets, SHAPES } from "./options";
import { HEIGHT, sketch, WIDTH } from "./sketch";

const PREVIEW = 238;
const layout = () => ({ arrangement: arrangement(), bars: bars() });

function save({ arrangement, bars }: Layout) {
  const values: Parameters<typeof change>[0] = { "luft.taskbar-arrangement": storeArrangement(arrangement) };
  for (const edge of EDGES) {
    const { autoHide, ...bar } = bars[edge];
    for (const [key, value] of Object.entries({ ...bar, "auto-hide": autoHide })) {
      const name = edge + "." + key;
      if (read(name) !== value) values[name] = value;
    }
  }
  change(values);
}

function Miniature({ preset, selected }: { preset: PresetName; selected: () => boolean }) {
  const { bands, islands } = sketch(PRESETS[preset]);
  return (
    <view class="relative shrink-0 overflow-hidden rounded-small bg-recess" style={{ width: WIDTH, height: HEIGHT }}>
      {bands.map(({ x, y, width, height }) => (
        <view class="absolute opacity-45 bg-text" style={{ x, y, width, height }} />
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

function Layouts({ onChoose }: { onChoose: () => void }) {
  const current = createMemo(() => presetIn(arrangement(), bars()));
  return (
    <Section title={t("settings-taskbar-presets")}>
      <Tiles columns={5} narrowest={106}>
        {presets.map(({ value, label }) => {
          const selected = () => value === current();
          return (
            <OptionTile
              label={t(label)}
              selected={selected}
              onClick={() => {
                onChoose();
                save(presetLayout(value, layout()));
              }}
            >
              <Miniature preset={value} selected={selected} />
            </OptionTile>
          );
        })}
      </Tiles>
    </Section>
  );
}

function SizeRow({ edge }: { edge: Edge }) {
  const smallest = createMemo(() => smallestSize(arrangement(), edge));
  return () => (
    <SliderRow
      label={t("settings-taskbar-size")}
      min={smallest()}
      max={LARGEST}
      step={1}
      current={() => sizeOf(bars(), arrangement(), edge)}
      apply={(size) => change({ [edge + ".size"]: size })}
      format={(size) => t("settings-taskbar-size-pixels", { size })}
    />
  );
}

function Bar({ edge, choose }: { edge: () => Edge; choose: (edge: Edge) => void }) {
  const edges = createMemo(() => edgesIn(arrangement()));
  const named = (edges: Edge[]) => edges.map((edge) => [edge, t("settings-taskbar-bar-" + edge)] as const);
  return (
    <Group>
      {() =>
        edges().length > 1 && (
          <SelectRow label={t("settings-taskbar-bar")} current={edge} options={named(edges())} choose={choose} />
        )
      }
      <SelectRow
        label={t("settings-edge")}
        current={edge}
        options={named(EDGES)}
        choose={(next) => {
          save(moveBar(layout(), edge(), next));
          choose(next);
        }}
      />
      {() => (
        <>
          {options(
            edge() + ".shape",
            "settings-taskbar-shape",
            SHAPES.map(({ value, label }) => [value, label]),
          )}
          <LookRow edge={edge()} />
          <SizeRow edge={edge()} />
          {options(
            edge() + ".auto-hide",
            "settings-taskbar-auto-hide",
            AUTO_HIDE.map(({ value, label }) => [value, label]),
          )}
        </>
      )}
    </Group>
  );
}

function Windows() {
  return (
    <Section title={t("settings-page-windows")}>
      <Group>
        {toggle("luft.taskbar-show-pinned", "settings-taskbar-show-pinned")}
        {toggle("luft.taskbar-badges", "settings-taskbar-badges")}
        {toggle("luft.taskbar-windows-per-workspace", "settings-taskbar-per-workspace")}
        {toggle("luft.taskbar-displays", "settings-taskbar-every-display", { on: "all", off: "primary" })}
        {() =>
          read("luft.taskbar-displays") === "all" &&
          toggle("luft.taskbar-windows-per-display", "settings-taskbar-per-display")
        }
      </Group>
    </Section>
  );
}

export function Taskbar() {
  const shown = createMemo(() => read<boolean>("luft.taskbar-shown"));
  const [picked, choose] = createSignal<Edge | null>(null);
  const current = createMemo(() => {
    const edge = picked();
    return edge && edgesIn(arrangement()).includes(edge) ? edge : mainEdge(arrangement());
  });
  return (
    <Sections>
      <view style={{ height: PREVIEW }}>
        <Desktop editor={{ select: choose, save }} />
      </view>
      <Group>{toggle("luft.taskbar-shown", "settings-taskbar-shown")}</Group>
      {() =>
        shown() && (
          <>
            <Layouts onChoose={() => choose(null)} />
            <Bar edge={current} choose={choose} />
            <Windows />
          </>
        )
      }
    </Sections>
  );
}
