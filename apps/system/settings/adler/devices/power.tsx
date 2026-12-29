import { createSignal, feed } from "@lantharos/adler";
import { colors, Icon, language, Spinner, Switch, t } from "@luft/porcelain";
import type { Battery, ChargeLimit, PowerState, Profiles } from "../../src/lib/bindings";
import { run } from "../connections/common";
import { heading, row, stepper } from "../controls";
import { choices } from "./tiles";
import { computer, Feature } from "../sections/shared";

const percent = (n: number) => Math.round(n) + "%";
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
      level: percent(limit.applied),
    });
  }
  if (limit.stopsAt === null) return t(limit.enabled ? "settings-power-limit-automatic" : "settings-power-limit-description");
  return t(limit.enabled ? "settings-power-limit-stops-at" : "settings-power-limit-description-at", {
    level: percent(limit.stopsAt),
  });
}

function chargeLimit(limit: ChargeLimit) {
  if (!limit.adjustable)
    return (
      limit.applied !== null &&
      row(t("settings-power-limit"), t("settings-power-limit-applied", { level: percent(limit.applied) }))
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
  const history = feed<number[] | null>("settings.history");
  const { capacity, cycles, limit } = battery;
  const health = [
    capacity && percent(Math.min(100, (100 * capacity.full) / capacity.design)),
    capacity && t("settings-power-capacity", { full: wattHours(capacity.full), design: wattHours(capacity.design) }),
    cycles.length > 0 &&
      t("settings-power-cycles", {
        count: cycles.at(-1)!,
        cycles: new Intl.ListFormat(language).format(cycles.map((n) => n.toLocaleString(language))),
      }),
  ]
    .filter(Boolean)
    .join(" · ");
  const [wide, resize] = createSignal(false);
  return (
    <>
      <view class="flex-col" onLayout={(w) => resize(w >= 540)}>
        <Feature
          icon={battery.charge === "charging" ? "battery-charging" : "battery-medium"}
          title={percent(battery.level)}
          description={status(battery)}
        >
          {() => {
            const samples = history();
            if (!wide() || !samples || samples.length < 2) return;
            return (
              <view class="w-[158px] h-[48px] items-end gap-0.5">
                {samples.slice(-24).map((value) => (
                  <view
                    class="w-0 grow rounded-[3px]"
                    style={{ height: Math.max(2, Math.min(48, value * 0.48)), background: colors.accent }}
                  />
                ))}
              </view>
            );
          }}
        </Feature>
      </view>
      {health && row(t("settings-power-health"), <view class="text-muted text-sm truncate">{health}</view>)}
      {!computer().preview && limit && chargeLimit(limit)}
    </>
  );
}

function profiles({ active, available, degraded }: Profiles) {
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
        {battery && batteryInfo(battery)}
        {state.profiles && profiles(state.profiles)}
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
        {devices.map((device) =>
          row(
            device.name || t("settings-power-device-" + (device.kind === "gamepad" ? "controller" : device.kind)),
            <view class="text-sm text-muted">
              {[device.charging && t("settings-power-charging"), percent(device.level)].filter(Boolean).join(" · ")}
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
            (v) => (v ? percent((100 * v) / keyboard.max) : t("settings-power-backlight-off")),
          )}
      </>
    );
  };
}
