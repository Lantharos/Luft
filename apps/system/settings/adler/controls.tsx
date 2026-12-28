import { createMemo, feed, post, type Child } from "@lantharos/adler";
import { colors, Switch, t } from "@luft/porcelain";

type Scalar = boolean | number | string;
type Option = [Scalar, string];

export function read<T extends Scalar | string[] = Scalar>(name: string): T {
  const [scope, key] = name.split(".") as [string, string];
  return feed<Record<string, T>>(scope)()![key]!;
}

export function change(values: Record<string, Scalar>) {
  post("settings.change", values);
}

export function heading(id: string) {
  return (
    <view class="pt-4 pb-1 text-[18px] font-semibold text-text" accessibility={{ role: "heading" }}>
      {t(id)}
    </view>
  );
}

export function row(label: string, control: Child) {
  return (
    <view class="min-h-[55px] py-1 items-center justify-between gap-4">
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
  const selected = createMemo(current);
  const label = t(id);
  return row(
    label,
    <view class="rounded-full bg-raised p-[3px] gap-0.5 items-center" accessibility={{ role: "group", label }}>
      {options.map(([value, text]) => {
        const active = () => selected() === value;
        const title = text.startsWith("settings-") ? t(text) : text;
        return (
          <view
            class="h-[31px] px-3 items-center justify-center rounded-full"
            accessibility={() => ({ role: "button", label: title, checked: active() })}
            style={() => ({
              minWidth: options.length <= 3 ? 81 : 58,
              background: active() ? { light: "#ffffff", dark: "#ffffff20" } : "#00000000",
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
