import { feed, post } from "@lantharos/adler";
import {
  SelectRow,
  SliderRow,
  Spinner,
  Stepper,
  StepperRow,
  SwitchRow,
  t,
  ToggleTile,
  type RowProps,
  type ToggleTileProps,
} from "@luft/kontur";
import { createTask } from "./bridge";

type Scalar = boolean | number | string;
type Setting = Scalar | string[] | number[] | [string, string[]][] | [string, string][];
type Extras = Pick<RowProps, "icon" | "detail">;

export function read<T extends Setting = Scalar>(name: string): T {
  const [scope, key] = name.split(".") as [string, string];
  return feed<Record<string, T>>(scope)()![key]!;
}

export function change(values: Record<string, Setting>) {
  post("settings.change", values);
}

/** A switch for a setting that has two values. */
export function toggle(name: string, id: string, { on = true, off = false, ...extras }: Extras & { on?: Scalar; off?: Scalar } = {}) {
  return (
    <SwitchRow
      label={t(id)}
      checked={() => read(name) === on}
      onChange={(checked) => change({ [name]: checked ? on : off })}
      {...extras}
    />
  );
}

interface TileExtras extends Pick<ToggleTileProps, "detail" | "extra" | "picture" | "tall"> {
  on?: Scalar;
  off?: Scalar;
}

/** The same as `toggle`, as a tile. */
export function toggleTile(name: string, id: string, icon: string, { on = true, off = false, ...extras }: TileExtras = {}) {
  return (
    <ToggleTile
      label={t(id)}
      icon={icon}
      checked={() => read(name) === on}
      onChange={(checked) => change({ [name]: checked ? on : off })}
      {...extras}
    />
  );
}

/** Sets an amount from inside a tile. */
export function amount(name: string, label: string, { min, max, step, format }: Range) {
  return (
    <Stepper
      label={label}
      current={() => read<number>(name)}
      apply={(value) => change({ [name]: value })}
      min={min}
      max={max}
      step={step}
      format={format}
    />
  );
}

interface SystemSwitchProps extends Omit<RowProps, "problem"> {
  checked: boolean;
  op: string;
  /** What to send along, which is whether it’s on unless said otherwise. */
  data?: (on: boolean) => unknown;
  /** Asks before turning it on. */
  ask?: () => void;
  /** Says what went wrong, for answers that aren’t meant to be read. */
  failure?: (error: string) => void;
}

/** A switch for something the system has to do, which can take a while. */
export function SystemSwitch({ checked, op, data = (on) => on, ask, failure, children, ...row }: SystemSwitchProps) {
  const { busy, start } = createTask();
  return (
    <SwitchRow
      {...row}
      checked={() => checked}
      disabled={busy}
      onChange={(on) => (on && ask ? ask() : start(op, data(on), undefined, failure))}
    >
      {children}
      {() => busy() && <Spinner />}
    </SwitchRow>
  );
}

export function options<T extends Scalar>(name: string, id: string, choices: [value: T, label: string][], extras?: Extras) {
  return (
    <SelectRow
      label={t(id)}
      current={() => read<T>(name)}
      options={choices.map(([value, label]) => [value, t(label)] as const)}
      choose={(next) => change({ [name]: next })}
      {...extras}
    />
  );
}

/** Choices whose labels are named after their values. */
export function select(name: string, id: string, values: string[], extras?: Extras) {
  return options(
    name,
    id,
    values.map((value) => [value, id + "-" + value]),
    extras,
  );
}

interface Range {
  min: number;
  max: number;
  step?: number;
  format?: (value: number) => string;
}

export function adjust(name: string, id: string, { min, max, step, format, ...extras }: Range & Extras) {
  const apply = (value: number) => change({ [name]: value });
  return (
    <StepperRow
      label={t(id)}
      current={() => read<number>(name)}
      apply={apply}
      min={min}
      max={max}
      step={step}
      format={format}
      {...extras}
    />
  );
}

export function slide(name: string, id: string, { min, max, step, format, ...extras }: Range & Extras) {
  const apply = (value: number) => change({ [name]: value });
  return (
    <SliderRow
      label={t(id)}
      current={() => read<number>(name)}
      apply={apply}
      min={min}
      max={max}
      step={step}
      format={format}
      {...extras}
    />
  );
}
