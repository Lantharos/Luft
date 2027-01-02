import { type Child } from "@lantharos/adler";
import { feed, post } from "@lantharos/adler/shell";
import {
  PictureTile,
  type IconName,
  type RowProps,
  SelectTile,
  SliderTile,
  type SliderTileProps,
  Spinner,
  Stepper,
  SwitchRow,
  t,
  ToggleTile,
  type ToggleTileProps,
} from "@lantharos/kontur";
import { createTask } from "./bridge";

type Scalar = boolean | number | string;
type Setting = Scalar | string[] | number[] | [string, string[]][] | [string, string][];

export function read<T extends Setting = Scalar>(name: string): T {
  const [scope, key] = name.split(".") as [string, string];
  return feed<Record<string, T>>(scope)()![key]!;
}

export function change(values: Record<string, Setting>) {
  post("settings.change", values);
}

interface TileExtras extends Pick<ToggleTileProps, "detail" | "extra" | "action" | "picture" | "tall"> {
  on?: Scalar;
  off?: Scalar;
  /** An organization decided this. */
  managed?: boolean;
}

/** A setting that has two values. */
export function toggleTile(
  name: string,
  id: string,
  icon: IconName,
  { on = true, off = false, managed, ...extras }: TileExtras = {},
) {
  return (
    <ToggleTile
      label={t(id)}
      icon={icon}
      checked={() => read(name) === on}
      onChange={(checked) => change({ [name]: checked ? on : off })}
      {...extras}
      {...(managed && { disabled: true, detail: t("ui-row-managed") })}
    />
  );
}

/** Sets an amount from inside a tile. */
export function amount(name: string, label: string, { min, max, step, format }: Range) {
  return (
    <Stepper
      label={label}
      value={() => read<number>(name)}
      onChange={(value) => change({ [name]: value })}
      min={min}
      max={max}
      step={step}
      format={format}
    />
  );
}

interface Request {
  op: string;
  /** What to send along, which is whether it’s on unless said otherwise. */
  data?: (on: boolean) => unknown;
  /** Asks before turning it on. */
  ask?: () => void;
  /** Says what went wrong, for answers that aren’t meant to be read. */
  failure?: (error: string) => void;
}

function createRequest({ op, data = (on) => on, ask, failure }: Request) {
  const { busy, start } = createTask();
  return { busy, send: (on: boolean) => (on && ask ? ask() : start(op, data(on), undefined, failure)) };
}

/** A switch for something the system has to do, which can take a while. */
export function SystemSwitch(props: Request & Omit<RowProps, "problem"> & { checked: boolean }) {
  const { checked, op, data, ask, failure, children, ...row } = props;
  const { busy, send } = createRequest(props);
  return (
    <SwitchRow {...row} checked={() => checked} disabled={busy} onChange={send}>
      {children}
      {() => busy() && <Spinner />}
    </SwitchRow>
  );
}

interface SystemTileProps extends Request, Pick<ToggleTileProps, "label" | "icon" | "detail" | "tall"> {
  checked: boolean;
  /** An organization decided this. */
  managed?: boolean;
}

/** The same as `SystemSwitch`, as a tile. */
export function SystemTile(props: SystemTileProps) {
  const { label, icon, detail, tall, checked, managed } = props;
  const { busy, send } = createRequest(props);
  return (
    <ToggleTile
      label={label}
      icon={icon}
      detail={managed ? t("ui-row-managed") : detail}
      tall={tall}
      checked={() => checked}
      disabled={() => managed || busy()}
      onChange={send}
      action={() => busy() && <Spinner />}
    />
  );
}

/** A setting with a few values. */
export function optionsTile<T extends Scalar>(name: string, id: string, icon: IconName, choices: [value: T, label: string][]) {
  return (
    <SelectTile
      icon={icon}
      label={t(id)}
      value={() => read<T>(name)}
      options={choices.map(([value, label]) => [value, t(label)] as const)}
      onChange={(next) => change({ [name]: next })}
    />
  );
}

interface Range {
  min: number;
  max: number;
  step?: number;
  format?: (value: number) => string;
}

/** A setting to change by feel. */
export function slideTile(name: string, id: string, extras: Omit<SliderTileProps, "label" | "value" | "onChange">) {
  return (
    <SliderTile
      label={t(id)}
      value={() => read<number>(name)}
      onChange={(value) => change({ [name]: value })}
      {...extras}
    />
  );
}

/** Drawn choices whose labels are named after their values. */
export function pictures<T extends string>(
  name: string,
  id: string,
  values: readonly T[],
  picture: (value: T, selected: () => boolean) => Child,
) {
  return (
    <PictureTile
      label={t(id)}
      value={() => read<string>(name) as T}
      options={values.map((value) => [value, t(id + "-" + value)] as const)}
      onChange={(value) => change({ [name]: value })}
      picture={picture}
    />
  );
}
