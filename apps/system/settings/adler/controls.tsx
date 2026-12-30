import { feed, post, type Child } from "@lantharos/adler";
import { Segmented, IconButton, Switch, t } from "@luft/porcelain";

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
    <view class="pt-5 pb-2.5 pl-1.5 items-center justify-between gap-3">
      <view class="text-[17px] font-semibold text-text" accessibility={{ role: "heading" }}>
        {title}
      </view>
      {action}
    </view>
  );
}

export function heading(id: string, action?: Child) {
  return <Heading title={t(id)} action={action} />;
}

export function Group({ children, spaced }: { children: Child; spaced?: boolean }) {
  return (
    <view class="flex-col bg-raised rounded-[16px] px-4 py-1" style={{ margin: spaced ? [12, 0, 0, 0] : undefined }}>
      {children}
    </view>
  );
}

export function section(id: string, ...rows: Child[]) {
  return [heading(id), <Group>{rows}</Group>];
}

export const rowHeight = 52;

export function row(label: string, control: Child, description?: string) {
  return (
    <view class="py-1 items-center justify-between gap-4" style={{ minHeight: rowHeight }}>
      {description ? (
        <view class="grow min-w-0 gap-1 py-2 flex-col">
          <view class="text-[15px] font-medium">{label}</view>
          <view class="text-sm text-muted">{description}</view>
        </view>
      ) : (
        <view class="text-[15px] font-medium text-text truncate" style={{ shrink: 1 }}>
          {label}
        </view>
      )}
      {control}
    </view>
  );
}

export function toggle(name: string, id: string, on: Scalar = true, off: Scalar = false) {
  const label = t(id);
  return row(
    label,
    <Switch
      label={label}
      checked={() => read(name) === on}
      onChange={(checked) => change({ [name]: checked ? on : off })}
    />,
  );
}

export function segment(id: string, current: () => Scalar, options: Option[], choose: (next: Scalar) => void) {
  return segmentLabel(t(id), current, options, choose);
}

export function segmentLabel(label: string, current: () => Scalar, options: Option[], choose: (next: Scalar) => void) {
  return row(label, segments(label, current, options, choose));
}

export function segments(label: string, current: () => Scalar, options: Option[], choose: (next: Scalar) => void) {
  return (
    <Segmented
      label={label}
      current={current}
      choose={choose}
      options={options.map(([value, text]) => [value, text.startsWith("settings-") ? t(text) : text] as const)}
    />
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

export function stepper(
  id: string,
  value: () => number,
  set: (next: number) => void,
  min: number,
  max: number,
  step: number,
  format: (v: number) => string,
  valueWidth = 91,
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
      <view class="px-1 justify-center" style={{ minWidth: valueWidth }}>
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
