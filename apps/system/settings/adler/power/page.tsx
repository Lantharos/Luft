import { createMemo, feed } from "@lantharos/adler";
import {
  colors,
  Group,
  Icon,
  OptionTile,
  percentPoints,
  Section,
  Sections,
  SelectRow,
  StepperRow,
  t,
  Tiles,
  ValueRow,
} from "@luft/kontur";
import { run } from "../shared/bridge";
import { adjust, change, options, read, toggle } from "../shared/controls";
import { computer } from "../shared/system";
import type { PowerState, Profiles } from "../shared/types";
import { BatteryLevel, BatteryOptions } from "./battery";
import { duration } from "./duration";

const SCREEN_OFF = [1, 2, 3, 5, 10, 15, 20, 30, 45, 60, 0];
const SLEEP = [5, 10, 15, 20, 30, 45, 60, 90, 120, 0];

const profiles: Record<string, { name: string; icon: string }> = {
  "power-saver": { name: "settings-power-profile-saver", icon: "leaf" },
  balanced: { name: "settings-power-profile-balanced", icon: "gauge" },
  performance: { name: "settings-power-profile-performance", icon: "zap" },
};

export const power = feed<PowerState | null>("settings.power");

function Mode({ active, available, degraded }: Profiles) {
  const lap = degraded.includes("lap-detected") ? "-lap" : "";
  const hot = degraded.includes("high-operating-temperature") ? "-hot" : "";
  return (
    <Section title={t("settings-power-mode")}>
      <Tiles columns={3} narrowest={130}>
        {available.map((profile) => {
          const known = profiles[profile];
          const selected = profile === active;
          return (
            <OptionTile
              label={known ? t(known.name) : profile}
              selected={() => selected}
              onClick={() => run("profile", { profile })}
            >
              <Icon name={known?.icon ?? "gauge"} size={26} color={selected ? colors.accent : colors.muted} />
            </OptionTile>
          );
        })}
      </Tiles>
      {active === "performance" && degraded.length > 0 && (
        <view class="text-body text-muted px-4">{t("settings-power-limited" + lap + hot)}</view>
      )}
    </Section>
  );
}

function Peripherals({ devices, keyboard }: PowerState) {
  const backlight = !computer().preview && keyboard;
  return (
    (devices.length > 0 || backlight) && (
      <Section title={t("settings-power-devices")}>
        <Group>
          {devices.map(({ name, kind, charging, level }) => (
            <ValueRow
              label={name || t("settings-power-device-" + (kind === "gamepad" ? "controller" : kind))}
              value={[charging && t("settings-power-charging"), percentPoints(level)].filter(Boolean).join(" · ")}
            />
          ))}
          {backlight && (
            <StepperRow
              label={t("settings-power-backlight")}
              current={() => backlight.level}
              apply={(level) => run("backlight", { id: backlight.id, level })}
              max={backlight.max}
              format={(level) => (level ? percentPoints((100 * level) / backlight.max) : t("settings-power-backlight-off"))}
            />
          )}
        </Group>
      </Section>
    )
  );
}

interface DelayProps {
  id: string;
  minutes: number[];
  seconds: () => number;
  choose: (seconds: number) => void;
}

function Delay({ id, minutes, seconds, choose }: DelayProps) {
  const offered = createMemo(() => {
    const all = minutes.map((count) => count * 60);
    const set = seconds();
    return (all.includes(set) ? all : [...all, set]).sort((a, b) => (a || Infinity) - (b || Infinity));
  });
  return () => (
    <SelectRow
      label={t(id)}
      current={seconds}
      options={offered().map((delay) => [delay, delay ? duration(delay) : t("settings-power-never")] as const)}
      choose={choose}
    />
  );
}

function sleep(source: "ac" | "battery", id: string) {
  const type = `power.sleep-inactive-${source}-type`;
  const timeout = `power.sleep-inactive-${source}-timeout`;
  return (
    <Delay
      id={id}
      minutes={SLEEP}
      seconds={() => (read(type) === "suspend" ? read<number>(timeout) : 0)}
      choose={(delay) => change(delay ? { [type]: "suspend", [timeout]: delay } : { [type]: "nothing" })}
    />
  );
}

function Inactive({ battery, saver }: { battery: () => boolean; saver: () => boolean }) {
  return (
    <Section title={t("settings-power-inactive")}>
      <Group>
        <Delay
          id="settings-power-screen-off"
          minutes={SCREEN_OFF}
          seconds={() => read<number>("session.idle-delay")}
          choose={(delay) => change({ "session.idle-delay": delay })}
        />
        {toggle("power.idle-dim", "settings-power-dim")}
        {() => read("power.idle-dim") && adjust("power.idle-brightness", "settings-dim", { min: 0, max: 100, step: 5, format: percentPoints })}
        {() => sleep("ac", battery() ? "settings-power-suspend-plugged-in" : "settings-power-suspend-inactive")}
        {() => battery() && sleep("battery", "settings-power-suspend-battery")}
        {() =>
          saver() && [
            toggle("power.power-saver-profile-on-low-battery", "settings-power-saver-low-battery"),
            () =>
              read("power.power-saver-profile-on-low-battery") &&
              adjust("power.power-saver-battery-level", "settings-power-saver-level", {
                min: 20,
                max: 50,
                step: 5,
                format: percentPoints,
              }),
          ]
        }
      </Group>
    </Section>
  );
}

export function Power() {
  const battery = createMemo(() => !!power()?.battery);
  const saver = createMemo(() => battery() && (power()?.profiles?.available.length ?? 0) > 1);
  return (
    <Sections>
      {() => battery() && <BatteryLevel battery={() => power()!.battery!} />}
      {() => {
        const modes = power()?.profiles;
        return modes && modes.available.length > 1 && !computer().preview && <Mode {...modes} />;
      }}
      {() => {
        const state = power()?.battery;
        return state && <BatteryOptions battery={state} />;
      }}
      <Inactive battery={battery} saver={saver} />
      <Group>
        {options("power.power-button-action", "settings-power-button", [
          ["suspend", "settings-power-button-suspend"],
          ["interactive", "settings-power-button-ask"],
          ["nothing", "settings-power-button-nothing"],
        ])}
      </Group>
      {() => {
        const state = power();
        return state && <Peripherals {...state} />;
      }}
    </Sections>
  );
}
