import { createTask, type Child } from "@lantharos/adler";
import {
  PictureTile,
  type IconName,
  type PlainMessageId,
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
import { read, set, type Setting, type SettingOf, type SettingValue } from "./settings";

interface TileExtras<Value> extends Pick<ToggleTileProps, "detail" | "extra" | "action" | "picture" | "tall"> {
  on?: Value;
  off?: Value;
  /** An organization decided this. */
  managed?: boolean;
}

/** A setting that has two values. */
export function toggleTile<Name extends Setting>(
  name: Name,
  id: PlainMessageId,
  icon: IconName,
  {
    on = true as SettingValue<Name>,
    off = false as SettingValue<Name>,
    managed,
    ...extras
  }: TileExtras<SettingValue<Name>> = {},
) {
  return (
    <ToggleTile
      label={t(id)}
      icon={icon}
      checked={() => read(name) === on}
      onChange={(checked) => set(name, checked ? on : off)}
      {...extras}
      {...(managed && { disabled: true, detail: t("ui-row-managed") })}
    />
  );
}

interface Range {
  min: number;
  max: number;
  step?: number;
  format?: (value: number) => string;
}

/** Sets an amount from inside a tile. */
export function amount(name: SettingOf<number>, label: string, { min, max, step, format }: Range) {
  return (
    <Stepper
      label={label}
      value={() => read(name)}
      onChange={(value) => set(name, value)}
      min={min}
      max={max}
      step={step}
      format={format}
    />
  );
}

interface Request {
  /** Has the system turn it on or off. */
  change: (on: boolean) => Promise<unknown>;
  /** Asks before turning it on. */
  ask?: () => void;
}

function createRequest({ change, ask }: Request) {
  const { busy, run } = createTask(change);
  return { busy, send: (on: boolean) => (on && ask ? ask() : void run(on)) };
}

/** A switch for something the system has to do, which can take a while. */
export function SystemSwitch(props: Request & Omit<RowProps, "problem"> & { checked: boolean }) {
  const { checked, change, ask, children, ...row } = props;
  const { busy, send } = createRequest({ change, ask });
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
export function SystemTile({ label, icon, detail, tall, checked, managed, ...request }: SystemTileProps) {
  const { busy, send } = createRequest(request);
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
export function optionsTile<Name extends SettingOf<string | number | boolean>>(
  name: Name,
  id: PlainMessageId,
  icon: IconName,
  choices: readonly (readonly [value: SettingValue<Name>, label: PlainMessageId])[],
) {
  return (
    <SelectTile
      icon={icon}
      label={t(id)}
      value={() => read(name)}
      options={choices.map(([value, label]) => [value, t(label)] as const)}
      onChange={(next) => set(name, next)}
    />
  );
}

/** A setting to change by feel. */
export function slideTile(
  name: SettingOf<number>,
  id: PlainMessageId,
  extras: Omit<SliderTileProps, "label" | "value" | "onChange">,
) {
  return <SliderTile label={t(id)} value={() => read(name)} onChange={(value) => set(name, value)} {...extras} />;
}

/** Drawn choices whose labels are named after their values. */
export function pictures<Id extends PlainMessageId, Value extends string>(
  name: SettingOf<string>,
  id: Id,
  values: readonly (Value & (`${Id}-${Value}` extends PlainMessageId ? Value : never))[],
  picture: (value: Value, selected: () => boolean) => Child,
) {
  return (
    <PictureTile
      label={t(id as PlainMessageId)}
      value={() => read(name) as Value}
      options={values.map((value) => [value, t(`${id}-${value}` as PlainMessageId)] as const)}
      onChange={(value) => set(name, value)}
      picture={picture}
    />
  );
}
