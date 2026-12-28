import { createMemo, feed, post, type Child } from "@lantharos/adler";
import { colors, IconButton, Switch, t } from "@luft/porcelain";

type Scalar = boolean | number | string;
type Setting = Scalar | string[] | number[] | [string, string[]][] | [string, string][];
type Option = [Scalar, string];

export function read<T extends Setting = Scalar>(name: string): T {
  const [scope, key] = name.split(".") as [string, string];
  return feed<Record<string, T>>(scope)()![key]!;
}

export function change(values: Record<string, Setting>) {
  post("settings.change", values);
}

export function Heading({ title, action }: { title: string; action?: Child }) {
  return (
    <view class="pt-5 pb-2.5 items-center justify-between gap-3">
      <view class="text-[20px] font-semibold text-accent" accessibility={{ role: "heading" }}>
        {title}
      </view>
      {action}
    </view>
  );
}

export function heading(id: string, action?: Child) {
  return <Heading title={t(id)} action={action} />;
}

export function Group({ children }: { children: Child }) {
  return <view class="flex-col bg-raised rounded-[16px] px-4 py-1">{children}</view>;
}

export function section(id: string, ...rows: Child[]) {
  return [heading(id), <Group>{rows}</Group>];
}

export const rowHeight = 52;

export function row(label: string, control: Child) {
  return (
    <view class="py-1 items-center justify-between gap-4" style={{ minHeight: rowHeight }}>
      <view class="text-[15px] font-medium text-text truncate" style={{ shrink: 1 }}>
        {label}
      </view>
      {control}
    </view>
  );
}

export function toggle(name: string, id: string, on: Scalar = true, off: Scalar = false) {
  const label = t(id);
  return row(
    label,
    <Switch label={label} checked={() => read(name) === on} onChange={(checked) => change({ [name]: checked ? on : off })} />,
  );
}

export function segment(id: string, current: () => Scalar, options: Option[], choose: (next: Scalar) => void) {
  return segmentLabel(t(id), current, options, choose);
}

export function segmentLabel(label: string, current: () => Scalar, options: Option[], choose: (next: Scalar) => void) {
  const selected = createMemo(current);
  return row(
    label,
    <view class="rounded-full bg-recess p-[3px] gap-0.5 items-center" accessibility={{ role: "group", label }}>
      {options.map(([value, text]) => {
        const active = () => selected() === value;
        const title = text.startsWith("settings-") ? t(text) : text;
        return (
          <view
            class="h-[31px] px-3 items-center justify-center rounded-full"
            accessibility={() => ({ role: "button", label: title, checked: active() })}
            style={() => ({
              minWidth: options.length <= 3 ? 81 : 58,
              background: active() ? colors.pressed : "#00000000",
              boxShadow: active() ? { y: 1, blur: 4, color: "#00000022" } : undefined,
              hover: active() ? undefined : { background: colors.hover },
            })}
            onClick={() => {
              if (!active()) choose(value);
            }}
          >
            <view class="text-sm font-medium" style={() => ({ color: active() ? colors.text : colors.muted })}>
              {title}
            </view>
          </view>
        );
      })}
    </view>,
  );
}

export function options(name: string, id: string, options: Option[]) {
  return segment(
    id,
    () => read(name),
    options,
    (next) => change({ [name]: next }),
  );
}

export function select(name: string, id: string, values: string[], prefix = id) {
  return options(
    name,
    id,
    values.map((value) => [value, prefix + "-" + value]),
  );
}

export function motion() {
  return segment(
    "settings-accessibility-motion",
    () => (!read("interface.enable-animations") ? "off" : read("seeing.reduced-motion") === "reduce" ? "reduced" : "full"),
    [
      ["full", "settings-accessibility-motion-full"],
      ["reduced", "settings-accessibility-motion-reduced"],
      ["off", "settings-accessibility-motion-off"],
    ],
    (mode) =>
      change(
        mode === "off"
          ? { "interface.enable-animations": false }
          : {
              "interface.enable-animations": true,
              "seeing.reduced-motion": mode === "reduced" ? "reduce" : "no-preference",
            },
      ),
  );
}

export function stepper(
  id: string,
  value: () => number,
  set: (next: number) => void,
  min: number,
  max: number,
  step: number,
  format: (v: number) => string,
) {
  const label = t(id);
  const adjust = (delta: number) => set(Math.min(max, Math.max(min, Math.round((value() + delta) * 100) / 100)));
  return row(
    label,
    <view class="items-center bg-recess rounded-xl p-0.5">
      <IconButton
        icon="minus"
        label={t("settings-datetime-decrease", { label })}
        onClick={() => adjust(-step)}
        disabled={() => value() <= min}
      />
      <view class="min-w-[91px] px-1 justify-center">
        <view class="text-sm font-semibold tabular-nums">{() => format(value())}</view>
      </view>
      <IconButton
        icon="plus"
        label={t("settings-datetime-increase", { label })}
        onClick={() => adjust(step)}
        disabled={() => value() >= max}
      />
    </view>,
  );
}

export function adjust(
  name: string,
  id: string,
  min: number,
  max: number,
  step: number,
  format: (v: number) => string = String,
) {
  return stepper(
    id,
    () => read<number>(name),
    (v) => change({ [name]: v }),
    min,
    max,
    step,
    format,
  );
}
