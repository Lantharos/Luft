import { createMemo, createSignal } from "@lantharos/adler";
import { colors, OptionTile, PictureTile, Section, Sections, Segmented, SliderTile, t, Tiles } from "@lantharos/kontur";
import {
  EDGES,
  edgesIn,
  isVerticalEdge,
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
  type Shape,
} from "@luft/taskbar";
import { optionsTile, toggleTile } from "../../shared/controls";
import { change, read, set, type Setting, type Settings } from "../../shared/settings";
import { arrangement, bars, Desktop, visible } from "./desktop";
import { Looks } from "./looks";
import { AUTO_HIDE, PRESETS as presets, SHAPES } from "./options";
import { HEIGHT, sketch, WIDTH } from "./sketch";

const PREVIEW = 238;
const layout = () => ({ arrangement: arrangement(), bars: bars() });

function save({ arrangement, bars }: Layout) {
  const values: Partial<Settings> = { "luft.taskbar-arrangement": storeArrangement(arrangement) };
  for (const edge of EDGES) {
    const { shape, look, size, autoHide } = bars[edge];
    const bar: Partial<Settings> = {
      [`${edge}.shape`]: shape,
      [`${edge}.look`]: look,
      [`${edge}.size`]: size,
      [`${edge}.auto-hide`]: autoHide,
    };
    for (const [name, value] of Object.entries(bar) as [Setting, never][]) {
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
      <Tiles fill columns={5} narrowest={118}>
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

const DRAWN = { width: 56, height: 36, bar: 7 };

/** A display with something along one edge. */
function Placed({ edge, shape = "bar", selected }: { edge: Edge; shape?: Shape; selected: () => boolean }) {
  const upright = isVerticalEdge(edge);
  const away = shape === "bar" ? 0 : 4;
  const long = (upright ? DRAWN.height : DRAWN.width) - 2 * away;
  const pieces = shape === "separate" ? [long * 0.2, long * 0.34, long * 0.2] : [long];
  return (
    <view
      class="rounded-small overflow-hidden bg-control"
      style={{
        width: DRAWN.width,
        height: DRAWN.height,
        padding: [away, away, away, away],
        direction: upright ? "row" : "column",
        justify: edge === "top" || edge === "left" ? "start" : "end",
      }}
    >
      <view class="justify-between" style={{ direction: upright ? "column" : "row" }}>
        {pieces.map((length) => (
          <view
            style={() => ({
              width: upright ? DRAWN.bar : length,
              height: upright ? length : DRAWN.bar,
              radius: away && 3,
              background: selected() ? colors.accent : colors.text,
            })}
          />
        ))}
      </view>
    </view>
  );
}

function Size({ edge }: { edge: Edge }) {
  const smallest = createMemo(() => smallestSize(visible(), edge));
  return () => (
    <SliderTile
      label={t("settings-taskbar-size")}
      min={smallest()}
      max={LARGEST}
      step={1}
      value={() => sizeOf(bars(), visible(), edge)}
      onChange={(size) => set(`${edge}.size`, size)}
      format={(size) => t("settings-taskbar-size-pixels", { size })}
    />
  );
}

function Bar({ edge, choose }: { edge: () => Edge; choose: (edge: Edge) => void }) {
  const edges = createMemo(() => edgesIn(visible()));
  const named = (edges: Edge[]) => edges.map((edge) => [edge, t(`settings-taskbar-bar-${edge}`)] as const);
  return (
    <Section
      title={t("settings-taskbar-bar")}
      action={() =>
        edges().length > 1 && (
          <Segmented label={t("settings-taskbar-bar")} value={edge} options={named(edges())} onChange={choose} />
        )
      }
    >
      {() => (
        <view class="flex-col gap-2">
          <Tiles narrowest={300}>
            <PictureTile
              label={t("settings-edge")}
              value={edge}
              options={named(EDGES)}
              onChange={(next) => {
                save(moveBar(layout(), edge(), next));
                choose(next);
              }}
              picture={(edge, selected) => <Placed edge={edge} selected={selected} />}
            />
            <PictureTile
              label={t("settings-taskbar-shape")}
              value={() => read(`${edge()}.shape`)}
              options={SHAPES.map(({ value, label }) => [value, t(label)] as const)}
              onChange={(shape) => set(`${edge()}.shape`, shape)}
              picture={(shape, selected) => <Placed edge={edge()} shape={shape} selected={selected} />}
            />
          </Tiles>
          <Looks edge={edge()} />
          <Tiles>
            <Size edge={edge()} />
            {optionsTile(
              `${edge()}.auto-hide`,
              "settings-taskbar-auto-hide",
              "eye-off",
              AUTO_HIDE.map(({ value, label }) => [value, label]),
            )}
          </Tiles>
        </view>
      )}
    </Section>
  );
}

function Windows() {
  return (
    <Section title={t("settings-page-windows")}>
      {() => (
        <Tiles fill>
          {toggleTile("luft.taskbar-show-pinned", "settings-taskbar-show-pinned", "view-pin")}
          {toggleTile("luft.taskbar-badges", "settings-taskbar-badges", "bell")}
          {toggleTile("luft.taskbar-windows-per-workspace", "settings-taskbar-per-workspace", "layers")}
          {toggleTile("luft.taskbar-displays", "settings-taskbar-every-display", "monitor", {
            on: "all",
            off: "primary",
          })}
          {read("luft.taskbar-displays") === "all" &&
            toggleTile("luft.taskbar-windows-per-display", "settings-taskbar-per-display", "app-window")}
        </Tiles>
      )}
    </Section>
  );
}

export function Taskbar() {
  const shown = createMemo(() => read("luft.taskbar-shown"));
  const [picked, choose] = createSignal<Edge | null>(null);
  const current = createMemo(() => {
    const edge = picked();
    return edge && edgesIn(visible()).includes(edge) ? edge : mainEdge(visible());
  });
  return (
    <Sections>
      <view class="flex-col gap-2">
        <view style={{ height: PREVIEW }}>
          <Desktop editor={{ select: choose, save }} />
        </view>
        {toggleTile("luft.taskbar-shown", "settings-taskbar-shown", "panel-bottom")}
      </view>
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
