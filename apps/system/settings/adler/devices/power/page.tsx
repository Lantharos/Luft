import { createMemo, type Child } from "@lantharos/adler";
import { feed } from "@lantharos/adler/shell";
import {
  colors,
  FigureTile,
  Icon,
  percentPoints,
  PictureTile,
  Section,
  Sections,
  SelectTile,
  SliderTile,
  t,
  Tiles,
  type IconName,
} from "@lantharos/kontur";
import { run } from "../../shared/bridge";
import { ManagedTile } from "../../shared/managed";
import { amount, change, optionsTile, read, toggleTile } from "../../shared/controls";
import { Screen, Shade } from "../../shared/screen";
import { computer } from "../../shared/system";
import type { PowerState, Profiles } from "./types";
import { BatteryOverview } from "./battery";
import { duration } from "./duration";
import { policy } from "../../shell/visibility";

const SCREEN_OFF = [1, 2, 3, 5, 10, 15, 20, 30, 45, 60, 0];
const SLEEP = [5, 10, 15, 20, 30, 45, 60, 90, 120, 0];

const profiles: Record<string, { name: string; icon: IconName }> = {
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
      <PictureTile
        untitled
        label={t("settings-power-mode")}
        value={() => active}
        options={available.map((profile) => [profile, profiles[profile] ? t(profiles[profile].name) : profile] as const)}
        onChange={(profile) => run("profile", { profile })}
        picture={(profile, selected) => (
          <Icon
            name={profiles[profile]?.icon ?? "gauge"}
            size={32}
            color={() => (selected() ? colors.accent : colors.text)}
          />
        )}
      />
      {active === "performance" && degraded.length > 0 && (
        <view class="text-body text-muted px-4">{t("settings-power-limited" + lap + hot)}</view>
      )}
    </Section>
  );
}

const kinds: Record<string, IconName> = {
  mouse: "mouse",
  keyboard: "keyboard",
  gamepad: "gamepad-2",
  headphones: "headphones",
  speaker: "speaker",
  touchpad: "square-mouse-pointer",
  phone: "smartphone",
  tablet: "tablet",
  pen: "pen",
};

function Peripherals({ devices, keyboard }: PowerState) {
  const backlight = !computer().preview && keyboard;
  return (
    (devices.length > 0 || backlight) && (
      <Section title={t("settings-power-devices")}>
        <Tiles columns={3} narrowest={170} fill>
          {[
            ...devices.map(({ name, kind, charging, level }) => (
              <FigureTile
                icon={charging ? "battery-charging" : (kinds[kind] ?? "battery-medium")}
                label={name || t("settings-power-device-" + (kind === "gamepad" ? "controller" : kind))}
                value={percentPoints(level)}
                fraction={() => level / 100}
                low={() => level <= 10}
              />
            )),
            backlight && (
              <SliderTile
                big
                label={t("settings-power-backlight")}
                value={() => backlight.level}
                onChange={(level) => run("backlight", { id: backlight.id, level })}
                max={backlight.max}
                step={1}
                format={(level) =>
                  level ? percentPoints((100 * level) / backlight.max) : t("settings-power-backlight-off")
                }
              />
            ),
          ]}
        </Tiles>
      </Section>
    )
  );
}

interface DelayProps {
  id: string;
  minutes: number[];
  seconds: () => number;
  choose: (seconds: number) => void;
  picture: Child;
  /** An organization decided this. */
  managed?: boolean;
}

const delayLabel = (seconds: number) => (seconds ? duration(seconds) : t("settings-power-never"));

function Delay({ id, minutes, seconds, choose, picture, managed }: DelayProps) {
  if (managed) return <ManagedTile label={t(id)} value={() => delayLabel(seconds())} picture={picture} />;
  const offered = createMemo(() => {
    const all = minutes.map((count) => count * 60);
    const set = seconds();
    return (all.includes(set) ? all : [...all, set]).sort((a, b) => (a || Infinity) - (b || Infinity));
  });
  return () => (
    <SelectTile
      icon="hourglass"
      picture={picture}
      label={t(id)}
      value={seconds}
      options={offered().map((delay) => [delay, delayLabel(delay)] as const)}
      onChange={choose}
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
      picture={<Asleep plugged={source === "ac"} />}
    />
  );
}

/** A display that’s fast asleep. */
function Asleep({ plugged }: { plugged: boolean }) {
  return (
    <Screen width={124}>
      <Shade amount={() => 0.94} />
      <view class="gap-0.5 font-semibold" style={{ color: "#ffffffb0" }}>
        <view style={{ fontSize: 26, y: 5 }}>z</view>
        <view style={{ fontSize: 19, y: 1 }}>z</view>
        <view style={{ fontSize: 13, y: -3 }}>z</view>
      </view>
      <view class="absolute" style={{ inset: [null, 5, 4, null] }}>
        <Icon name={plugged ? "battery-charging" : "battery-medium"} size={12} color="#ffffff90" />
      </view>
    </Screen>
  );
}

function Inactive({ battery, saver }: { battery: () => boolean; saver: () => boolean }) {
  return (
    <Section title={t("settings-power-inactive")}>
      {() => (
        <Tiles columns={battery() ? 3 : 2} narrowest={170} fill>
          <Delay
            id="settings-power-screen-off"
            minutes={SCREEN_OFF}
            seconds={() => read<number>("session.idle-delay")}
            choose={(delay) => change({ "session.idle-delay": delay })}
            managed={policy()!["screen-lock"]["screen-off"] !== null}
            picture={
              <Screen width={124}>
                <Shade amount={() => 0.62} />
              </Screen>
            }
          />
          {sleep("ac", battery() ? "settings-power-suspend-plugged-in" : "settings-power-suspend-inactive")}
          {battery() && sleep("battery", "settings-power-suspend-battery")}
        </Tiles>
      )}
      {() => (
        <Tiles fill narrowest={300}>
          {toggleTile("power.idle-dim", "settings-power-dim", "sun", {
            extra: () =>
              amount("power.idle-brightness", t("settings-dim"), { min: 0, max: 100, step: 5, format: percentPoints }),
          })}
          {saver() &&
            toggleTile("power.power-saver-profile-on-low-battery", "settings-power-saver-low-battery", "leaf", {
              extra: () =>
                amount("power.power-saver-battery-level", t("settings-power-saver-level"), {
                  min: 20,
                  max: 50,
                  step: 5,
                  format: percentPoints,
                }),
            })}
          {optionsTile("power.power-button-action", "settings-power-button", "power", [
            ["suspend", "settings-power-button-suspend"],
            ["interactive", "settings-power-button-ask"],
            ["nothing", "settings-power-button-nothing"],
          ])}
        </Tiles>
      )}
    </Section>
  );
}

export function Power() {
  const battery = createMemo(() => !!power()?.battery);
  const saver = createMemo(() => battery() && (power()?.profiles?.available.length ?? 0) > 1);
  return (
    <Sections>
      {() => battery() && <BatteryOverview battery={() => power()!.battery!} />}
      {() => {
        const modes = power()?.profiles;
        return modes && modes.available.length > 1 && !computer().preview && <Mode {...modes} />;
      }}
      <Inactive battery={battery} saver={saver} />
      {() => {
        const state = power();
        return state && <Peripherals {...state} />;
      }}
    </Sections>
  );
}
