import { createSignal, feed } from "@lantharos/adler";
import { colors, Icon, Spinner, Switch, t, formats, language, percentPoints } from "@luft/porcelain";
import type { Battery, ChargeLimit, PowerState, Profiles } from "../../src/lib/bindings";
import { run } from "../connections/common";
import { Group, heading, row, stepper, toggle } from "../controls";
import { choices } from "./tiles";
import { computer } from "../sections/shared";

const watts = (watts: number) => t("ui-power-watts", { watts: Math.round(watts * 10) / 10 });
const wattHours = (value: number) => t("settings-power-watt-hours", { value });
export function duration(seconds: number) {
  const minutes = Math.round(seconds / 60);
  if (!minutes) return t("settings-power-duration-under-minute");
  if (minutes < 60) return t("settings-power-duration-minutes", { minutes });
  const hours = Math.floor(minutes / 60);
  return minutes % 60
    ? t("settings-power-duration-hours-minutes", { hours, minutes: minutes % 60 })
    : t("settings-power-duration-hours", { hours });
}

function status(battery: Battery) {
  const { charge, rate, untilFull, untilEmpty } = battery;
  const power = rate === null ? null : watts(rate);
  if (charge === "charging") {
    if (!untilFull) return power ? t("settings-power-charging-at", { power }) : t("settings-power-charging");
    const time = duration(untilFull);
    return power
      ? t("settings-power-charging-at-until-full", { power, time })
      : t("settings-power-charging-until-full", { time });
  }
  if (charge === "discharging") {
    if (!untilEmpty) return power ? t("settings-power-on-battery-using", { power }) : t("settings-power-on-battery");
    const time = duration(untilEmpty);
    return power ? t("settings-power-time-left-using", { power, time }) : t("settings-power-time-left", { time });
  }
  return t("settings-power-" + charge);
}

function limitLabel(limit: ChargeLimit) {
  if (limit.elsewhere) {
    if (limit.applied === null) return t("settings-power-limit-elsewhere-off");
    return t(limit.enabled ? "settings-power-limit-elsewhere-changed" : "settings-power-limit-elsewhere-on", {
      level: percentPoints(limit.applied),
    });
  }
  if (limit.stopsAt === null) return t(limit.enabled ? "settings-power-limit-automatic" : "settings-power-limit-description");
  return t(limit.enabled ? "settings-power-limit-stops-at" : "settings-power-limit-description-at", {
    level: percentPoints(limit.stopsAt),
  });
}

function chargeLimit(limit: ChargeLimit) {
  if (!limit.adjustable)
    return (
      limit.applied !== null &&
      row(t("settings-power-limit"), t("settings-power-limit-applied", { level: percentPoints(limit.applied) }))
    );
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal(false);
  const label = t("settings-power-limit");
  return (
    <view class="flex-col mb-3">
      {row(label, () =>
        busy() ? (
          <Spinner />
        ) : (
          <Switch
            label={label}
            checked={limit.enabled}
            onChange={(enabled) => {
              setBusy(true);
              setError(false);
              run(
                "limit",
                { enabled },
                undefined,
                () => setBusy(false),
                () => setError(true),
              );
            }}
          />
        ),
      )}
      <view class="text-sm text-muted">{() => (error() ? t("settings-power-limit-failed") : limitLabel(limit))}</view>
    </view>
  );
}

function batteryInfo(battery: Battery) {
  const { capacity, cycles, limit } = battery;
  const health = [
    capacity && percentPoints(Math.min(100, (100 * capacity.full) / capacity.design)),
    capacity && t("settings-power-capacity", { full: wattHours(capacity.full), design: wattHours(capacity.design) }),
    cycles.length > 0 &&
      t("settings-power-cycles", {
        count: cycles.at(-1)!,
        cycles: new Intl.ListFormat(language).format(cycles.map((n) => n.toLocaleString(formats))),
      }),
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <>
      {health && row(t("settings-power-health"), <view class="text-muted text-sm truncate">{health}</view>)}
      {!computer().preview && limit && chargeLimit(limit)}
    </>
  );
}

function batteryHero(battery: Battery) {
  const history = feed<number[] | null>("settings.history");
  const [wide, resize] = createSignal(false);
  const low = battery.charge === "discharging" && battery.level <= 10;
  return (
    <view class="gap-6 items-center p-5 rounded-[22px] bg-raised" onLayout={(w) => resize(w >= 560)}>
      <view class="shrink-0 items-center gap-[3px]">
        <view class="w-[96px] h-[50px] p-0.5 rounded-[14px]" style={{ borderWidth: 3, borderColor: colors.selected }}>
          <view
            class="h-full rounded-[9px]"
            style={() => ({
              width: `${battery.level}%`,
              background: low ? { light: "#b73731", dark: "#bb4640" } : colors.accent,
            })}
          />
        </view>
        <view class="w-[5px] h-4 rounded-full bg-selected" />
      </view>
      <view class="grow min-w-0 flex-col gap-0.5">
        <view class="text-[28px] font-semibold tabular-nums">{percentPoints(battery.level)}</view>
        <view class="text-sm text-muted truncate">{status(battery)}</view>
      </view>
      {() => {
        const samples = history();
        if (!wide() || !samples || samples.length < 2) return;
        return (
          <view class="w-[158px] h-[48px] items-end gap-0.5">
            {samples.slice(-24).map((value) => (
              <view
                class="w-0 grow rounded-[3px]"
                style={() => ({ height: Math.max(2, Math.min(48, value * 0.48)), background: colors.accent })}
              />
            ))}
          </view>
        );
      }}
    </view>
  );
}

function profiles({ active, available, degraded }: Profiles, first: boolean) {
  const names: Record<string, string> = {
    "power-saver": "settings-power-profile-saver",
    balanced: "settings-power-profile-balanced",
    performance: "settings-power-profile-performance",
  };
  const icons: Record<string, string> = { "power-saver": "leaf", balanced: "gauge", performance: "zap" };
  if (available.length < 2 || computer().preview) return;
  const lap = degraded.includes("lap-detected"),
    hot = degraded.includes("high-operating-temperature");
  return (
    <>
      {choices(
        "settings-power-mode",
        available.map((id) => ({ id, label: names[id] ? t(names[id]) : id })),
        () => active,
        (profile) => run("profile", { profile }),
        (id, on) => () => <Icon name={icons[id] ?? "gauge"} size={26} color={on() ? colors.accent : colors.muted} />,
        undefined,
        first,
      )}
      {active === "performance" && degraded.length > 0 && (
        <view class="text-sm text-muted mb-2">{t("settings-power-limited" + (lap ? "-lap" : "") + (hot ? "-hot" : ""))}</view>
      )}
    </>
  );
}

export const power = feed<PowerState | null>("settings.power");
export function Hardware() {
  return () => {
    const state = power();
    if (!state) return;
    const { battery } = state;
    return (
      <>
        {battery && batteryHero(battery)}
        {state.profiles && profiles(state.profiles, !battery)}
        {battery && (
          <Group spaced>
            {batteryInfo(battery)}
            {toggle("interface.show-battery-percentage", "settings-power-show-percentage")}
          </Group>
        )}
      </>
    );
  };
}

export function Peripherals() {
  return () => {
    const state = power();
    if (!state) return;
    const { keyboard, devices } = state;
    if (!devices.length && (!keyboard || computer().preview)) return;
    return (
      <>
        {heading("settings-power-devices")}
        <Group>
          {devices.map((device) =>
            row(
              device.name || t("settings-power-device-" + (device.kind === "gamepad" ? "controller" : device.kind)),
              <view class="text-sm text-muted">
                {[device.charging && t("settings-power-charging"), percentPoints(device.level)].filter(Boolean).join(" · ")}
              </view>,
            ),
          )}
          {keyboard &&
            !computer().preview &&
            stepper(
              "settings-power-backlight",
              () => keyboard.level,
              (level) => run("backlight", { id: keyboard.id, level }),
              0,
              keyboard.max,
              1,
              (v) => (v ? percentPoints((100 * v) / keyboard.max) : t("settings-power-backlight-off")),
            )}
        </Group>
      </>
    );
  };
}
