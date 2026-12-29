import { dropdown } from "../devices/dropdown";
import { BrightnessControls } from "../devices/brightness";
import { createMemo, createSignal, feed, post, type Child } from "@lantharos/adler";
import { Button, colors, IconButton, Switch, t, percent } from "@luft/porcelain";
import { change, Group, read, row } from "../controls";
import { choices } from "../devices/tiles";
import { computer, chooseOption, type Choice } from "./shared";
import { inRow, isValidLayout, normalized, snap } from "../../src/lib/panels/devices/display/layout";

type RawMode = [string, number, number, number, boolean, boolean, boolean];
type RawHead = [[string, string, string, string], boolean, boolean, boolean, [number, number, number, number], RawMode[]];
export type DisplayState = [number, boolean, RawHead[]];

function parse([[id, make, model, serial], builtin, enabled, direct, [x, y, scale, transform], raw]: RawHead) {
  const modes = raw.map(([key, width, height, millihertz, preferred, current, variable]) => ({
    key,
    width,
    height,
    hz: millihertz / 1000,
    preferred,
    current,
    variable,
  }));
  const mode = modes.find((m) => m.current) ?? modes.find((m) => m.preferred) ?? modes[0];
  return {
    id,
    key: [make, model, serial].join(":"),
    direct,
    name: [make, model].join(" ").trim() || id,
    enabled,
    builtin,
    x,
    y,
    scale: scale || 1,
    transform,
    modes,
    mode,
  };
}
type Display = ReturnType<typeof parse>;
type Mode = Display["mode"];
const size = (m: Mode) => m.width + " × " + m.height;
function bounds(head: Display) {
  const {
    id,
    x,
    y,
    scale,
    transform,
    mode: { width, height },
  } = head;
  const turned = transform % 2;
  return {
    id,
    x,
    y,
    width: Math.round((turned ? height : width) / scale),
    height: Math.round((turned ? width : height) / scale),
  };
}
function tidy(heads: Display[]) {
  const active = heads.filter((d) => d.enabled).sort((a, b) => a.x - b.x || a.y - b.y);
  const boxes = active.map(bounds);
  const layout = isValidLayout(boxes) ? normalized(boxes) : inRow(boxes);
  return heads.map((head) => {
    const rect = layout.find((r) => r.id === head.id);
    return rect ? { ...head, x: rect.x, y: rect.y } : head;
  });
}
const scales = (mode: Mode) =>
  Array.from({ length: 13 }, (_, i) => 1 + i / 4).filter((s) => s === 1 || (mode.width / s >= 800 && mode.height / s >= 480));
function closest(values: number[], target: number) {
  return values.reduce((a, b) => (Math.abs(b - target) < Math.abs(a - target) ? b : a));
}

function scaleTiles(scales: number[], current: number, select: (value: number) => void) {
  const options = scales.map((id) => ({ id, label: percent(id) }));
  const start = Math.min(Math.max(scales.indexOf(current) - 2, 0), Math.max(0, scales.length - 6));
  const visible = options.slice(start, start + 6);
  const first = visible[0].id;
  return choices(
    "settings-display-scale",
    visible,
    () => current,
    select,
    (id) => (
      <view class="font-semibold" style={{ fontSize: 13 + (13 * (id - first)) / Math.max(0.01, visible.at(-1)!.id - first) }}>
        Aa
      </view>
    ),
    options.length > 6 && (
      <IconButton
        icon="ellipsis"
        label={t("settings-apps-choose")}
        onClick={() => chooseOption(t("settings-display-scale"), options, () => current, select)}
      />
    ),
  );
}

function picker<T extends string | number>(label: string, options: Choice<T>[], current: () => T, choose: (value: T) => void) {
  return (
    <view class="h-[62px] gap-2 items-center justify-between">
      <view class="text-sm grow min-w-0 truncate">{label}</view>
      {dropdown(label, options, current, choose)}
    </view>
  );
}

function editDisplays([serial, auto, heads]: DisplayState) {
  const original = heads.map(parse);
  const [draft, setDraft] = createSignal(original);
  const [selected, select] = createSignal(original.find((item) => item.enabled)!.id);
  const [width, setWidth] = createSignal(0);
  const active = createMemo(() => draft().filter((item) => item.enabled));
  const mirrored = createMemo(
    () => active().length > 1 && active().every((d) => d.x === active()[0].x && d.y === active()[0].y),
  );
  const common = original[0].modes.filter((mode) =>
    original.every((d) => d.modes.some((m) => size(m) === size(mode) && !m.variable)),
  );
  const stage = (head: Display, patch: Partial<Display>) => {
    const next = draft().map((entry) => (entry.id === head.id ? { ...entry, ...patch } : entry));
    setDraft(tidy(next));
  };
  const mirror = (resolution: Mode) => {
    const lead = active()[0];
    const matches = draft().map(
      (head) => head.modes.filter((m) => size(m) === size(resolution) && !m.variable).sort((a, b) => b.hz - a.hz)[0],
    );
    const scale = closest(scales(matches[0]), lead.scale);
    setDraft(
      draft().map((head, i) => ({ ...head, enabled: true, x: 0, y: 0, scale, mode: matches[i], transform: lead.transform })),
    );
  };
  const apply = () => {
    const groups = mirrored()
      ? [[0, 0, active()[0].scale, active()[0].transform, active().map((d) => [d.id, d.mode.key])]]
      : active().map((d) => [d.x, d.y, d.scale, d.transform, [[d.id, d.mode.key]]]);
    post("settings.displays.apply", { serial, groups });
  };
  return (
    <>
      <view class="relative bg-raised rounded-[22px] overflow-hidden h-[256px]" onLayout={(w) => setWidth(w)}>
        {() => {
          const rects = normalized(active().map(bounds));
          const maxW = Math.max(...rects.map((r) => r.x + r.width));
          const maxH = Math.max(...rects.map((r) => r.y + r.height));
          if (width() < 80) return;
          const zoom = Math.min((width() - 80) / maxW, 176 / maxH);
          const shown = mirrored() ? rects.slice(0, 1) : rects;
          return shown.map((rect) => {
            const [delta, setDelta] = createSignal({ x: 0, y: 0 });
            const left = (width() - maxW * zoom) / 2 + rect.x * zoom;
            const top = (256 - maxH * zoom) / 2 + rect.y * zoom;
            return (
              <view
                class="absolute rounded-[12px] p-2.5 items-center justify-center bg-hover hover:bg-selected"
                style={() => ({
                  x: left + delta().x,
                  y: top + delta().y,
                  width: rect.width * zoom,
                  height: rect.height * zoom,
                  borderWidth: 2,
                  borderColor: mirrored() || selected() === rect.id ? colors.accent : "#00000000",
                })}
                onClick={() => select(rect.id)}
                onDrag={
                  shown.length === 1
                    ? undefined
                    : {
                        start: () => select(rect.id),
                        move: (dx, dy) => setDelta({ x: dx, y: dy }),
                        cancel: () => setDelta({ x: 0, y: 0 }),
                        end: () => {
                          const next = snap(rects, rect.id, rect.x + delta().x / zoom, rect.y + delta().y / zoom);
                          setDelta({ x: 0, y: 0 });
                          if (next)
                            stage(
                              active().find((d) => d.id === rect.id)!,
                              { x: next.x, y: next.y },
                            );
                        },
                      }
                }
              >
                {active()[0].id === rect.id && (
                  <view
                    class="absolute top-1 left-1.5 right-1.5 h-[3px] rounded-full opacity-50"
                    style={{ background: colors.muted }}
                  />
                )}
                <view class="text-[13px] font-medium truncate">
                  {mirrored() ? t("settings-display-mirrored") : original.find((h) => h.id === rect.id)!.name}
                </view>
              </view>
            );
          });
        }}
      </view>
      {original.length > 1 && (common.length > 0 || mirrored()) && (
        <Group spaced>
          {row(
            t("settings-display-mirror"),
            <Switch
              label={t("settings-display-mirror")}
              checked={mirrored}
              onChange={(on) =>
                on ? mirror(common.find((m) => size(m) === size(active()[0].mode)) ?? common[0]) : setDraft(tidy(draft()))
              }
            />,
          )}
        </Group>
      )}
      {() => {
        const head = mirrored() ? active()[0] : draft().find((d) => d.id === selected())!;
        const mode = head.mode;
        const resolutions = [...new Set((mirrored() ? common : head.modes).map(size))];
        const variants = head.modes.filter((m) => size(m) === size(mode));
        const rates = [...new Set(variants.map((m) => m.hz))].sort((a, b) => b - a);
        const scaleChoices = [...new Set([...scales(mode), head.scale])].sort((a, b) => a - b);
        const use = (next: Mode) =>
          stage(head, { mode: next, scale: closest(scales(next), (head.scale * next.width) / mode.width) });
        return (
          <>
            <view class="px-2 mt-7 mb-3 text-[15px] font-semibold truncate">
              {mirrored() ? t("settings-display-mirrored") : head.name}
            </view>
            <Group>
              {original.length > 1 &&
                !mirrored() &&
                picker(
                  t("settings-page-display"),
                  original.map((d) => ({ id: d.id, label: d.name + " · " + d.id })),
                  selected,
                  select,
                )}
              {!mirrored() &&
                (active().length > 1 || !head.enabled) &&
                row(
                  t("settings-display-use"),
                  <Switch
                    label={t("settings-display-use")}
                    checked={head.enabled}
                    onChange={(enabled) => stage(head, { enabled })}
                  />,
                )}
              {head.enabled && (
                <>
                  {active().length > 1 &&
                    !mirrored() &&
                    picker(
                      t("settings-display-main"),
                      active().map((d) => ({ id: d.id, label: d.id })),
                      () => active()[0].id,
                      (id) => setDraft([draft().find((d) => d.id === id)!, ...draft().filter((d) => d.id !== id)]),
                    )}
                  {picker(
                    t("settings-display-resolution-title"),
                    resolutions.map((id) => ({ id, label: id })),
                    () => size(mode),
                    (id) => {
                      if (mirrored()) return mirror(common.find((m) => size(m) === id)!);
                      const choices = head.modes.filter((m) => size(m) === id).sort((a, b) => b.hz - a.hz);
                      use(choices.find((m) => m.hz === mode.hz && m.variable === mode.variable) ?? choices[0]);
                    },
                  )}
                  {!mirrored() &&
                    picker(
                      t("settings-display-refresh-rate-title"),
                      rates.map((id) => ({ id, label: t("settings-display-refresh-rate", { rate: id }) })),
                      () => mode.hz,
                      (rate) =>
                        use(
                          variants.find((m) => m.hz === rate && m.variable === mode.variable) ??
                            variants.find((m) => m.hz === rate)!,
                        ),
                    )}
                  {!mirrored() &&
                    variants.some((m) => m.hz === mode.hz && m.variable !== mode.variable) &&
                    picker(
                      t("settings-display-variable-refresh"),
                      ["off", "games", "fullscreen"].map((id) => ({
                        id,
                        label: t("settings-display-variable-refresh-" + id),
                      })),
                      () => (mode.variable ? read<string>("luft.variable-refresh") : "off"),
                      (choice) => {
                        const variable = choice !== "off";
                        if (variable) change({ "luft.variable-refresh": choice });
                        if (variable !== mode.variable) use(variants.find((m) => m.hz === mode.hz && m.variable === variable)!);
                      },
                    )}
                  {!mirrored() &&
                    !head.builtin &&
                    head.direct &&
                    row(
                      t("settings-display-touch-taskbar"),
                      <Switch
                        label={t("settings-display-touch-taskbar")}
                        checked={() => !read<string[]>("luft.touch-taskbar-off").includes(head.key)}
                        onChange={(on) => {
                          const others = read<string[]>("luft.touch-taskbar-off").filter((key) => key !== head.key);
                          change({ "luft.touch-taskbar-off": on ? others : [...others, head.key] });
                        }}
                      />,
                    )}
                </>
              )}
            </Group>
            {head.enabled && (
              <>
                {scaleChoices.length > 1 &&
                  scaleTiles(scaleChoices, head.scale, (scale) =>
                    mirrored() ? setDraft(draft().map((h) => ({ ...h, scale }))) : stage(head, { scale }),
                  )}
                {!(auto && head.builtin) &&
                  choices(
                    "settings-display-orientation",
                    ["landscape", "portrait-right", "landscape-flipped", "portrait-left"].map((key, id) => ({
                      id,
                      label: t("settings-display-orientation-" + key),
                    })),
                    () => head.transform,
                    (transform) =>
                      mirrored() ? setDraft(draft().map((h) => ({ ...h, transform }))) : stage(head, { transform }),
                    (id, on) => (
                      <view
                        class="w-10 h-[26px] rounded-[5px] border-[2px] items-center justify-center"
                        style={() => ({ rotate: id * 90, borderColor: on() ? colors.accent : colors.muted })}
                      >
                        <view
                          class="absolute top-[4px] w-6 h-[3px] rounded-full"
                          style={() => ({ background: on() ? colors.accent : colors.muted })}
                        />
                      </view>
                    ),
                  )}
              </>
            )}
          </>
        );
      }}
      {() =>
        draft() !== original && (
          <view class="gap-2 justify-end pt-3">
            <Button label={t("settings-display-reset")} onClick={() => setDraft(original)} />
            {!computer().preview && <Button label={t("settings-display-apply")} primary onClick={apply} />}
          </view>
        )
      }
      <BrightnessControls monitors={original} />
    </>
  );
}

export function MonitorLayout(props: { fallback: () => Child }) {
  const state = feed<DisplayState | null>("settings.display");
  return () => {
    const data = state();
    return data && data[2].some((head) => head[2]) && data[2].every((head) => head[5].length)
      ? editDisplays(data)
      : props.fallback();
  };
}
