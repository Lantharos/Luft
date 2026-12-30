import { createSignal, feed, type Accessor } from "@lantharos/adler";
import { colors, formats, Group, language, percentPoints, SwitchRow, t, ValueRow } from "@luft/kontur";
import { createTask } from "../shared/bridge";
import { toggle } from "../shared/controls";
import { computer } from "../shared/system";
import type { Battery, ChargeLimit } from "../shared/types";
import { duration } from "./duration";

const LOW = 10;
const SAMPLES = 24;
const CHART = 48;

const watts = (value: number) => t("ui-power-watts", { watts: Math.round(value * 10) / 10 });
const wattHours = (value: number) => t("settings-power-watt-hours", { value });

function status({ charge, rate, untilFull, untilEmpty }: Battery) {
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

export function BatteryLevel({ battery }: { battery: Accessor<Battery> }) {
  const history = feed<number[] | null>("settings.history");
  const [wide, resize] = createSignal(false);
  const low = () => battery().charge === "discharging" && battery().level <= LOW;
  return (
    <view class="gap-6 items-center p-5 rounded-group bg-raised" onLayout={(width) => resize(width >= 560)}>
      <view class="shrink-0 items-center gap-[3px]">
        <view class="w-[96px] h-[50px] p-0.5 rounded-group" style={{ borderWidth: 3, borderColor: colors.selected }}>
          <view
            class="h-full rounded-small"
            style={() => ({ width: `${battery().level}%`, background: low() ? colors.danger : colors.accent })}
          />
        </view>
        <view class="w-[5px] h-4 rounded-full bg-selected" />
      </view>
      <view class="grow min-w-0 flex-col gap-0.5">
        <view class="text-page font-semibold tabular-nums">{() => percentPoints(battery().level)}</view>
        <view class="text-body text-muted truncate">{() => status(battery())}</view>
      </view>
      {() => {
        const samples = history();
        if (!wide() || !samples || samples.length < 2) return;
        return (
          <view class="w-[158px] items-end gap-0.5" style={{ height: CHART }}>
            {samples.slice(-SAMPLES).map((level) => (
              <view
                class="w-0 grow bg-accent"
                style={{ radius: 3, height: Math.max(2, (Math.min(100, level) / 100) * CHART) }}
              />
            ))}
          </view>
        );
      }}
    </view>
  );
}

function limitDetail({ elsewhere, applied, enabled, stopsAt }: ChargeLimit) {
  if (elsewhere) {
    if (applied === null) return t("settings-power-limit-elsewhere-off");
    return t(enabled ? "settings-power-limit-elsewhere-changed" : "settings-power-limit-elsewhere-on", {
      level: percentPoints(applied),
    });
  }
  if (stopsAt === null) return t(enabled ? "settings-power-limit-automatic" : "settings-power-limit-description");
  return t(enabled ? "settings-power-limit-stops-at" : "settings-power-limit-description-at", { level: percentPoints(stopsAt) });
}

function Limit({ limit }: { limit: ChargeLimit }) {
  const { busy, start } = createTask();
  const [failed, fail] = createSignal(false);
  const label = t("settings-power-limit");
  if (!limit.adjustable)
    return limit.applied !== null && <ValueRow label={label} value={t("settings-power-limit-applied", { level: percentPoints(limit.applied) })} />;
  return (
    <SwitchRow
      label={label}
      detail={limitDetail(limit)}
      problem={() => failed() && t("settings-power-limit-failed")}
      checked={() => limit.enabled}
      disabled={busy}
      onChange={(enabled) => {
        fail(false);
        start("limit", { enabled }, undefined, () => fail(true));
      }}
    />
  );
}

export function BatteryOptions({ battery: { capacity, cycles, limit } }: { battery: Battery }) {
  const wear = [
    capacity && t("settings-power-capacity", { full: wattHours(capacity.full), design: wattHours(capacity.design) }),
    cycles.length > 0 &&
      t("settings-power-cycles", {
        count: cycles.at(-1)!,
        cycles: new Intl.ListFormat(language).format(cycles.map((count) => count.toLocaleString(formats))),
      }),
  ].filter(Boolean);
  return (
    <Group>
      {wear.length > 0 && (
        <ValueRow
          label={t("settings-power-health")}
          detail={wear.join(" · ")}
          value={capacity ? percentPoints(Math.min(100, (100 * capacity.full) / capacity.design)) : ""}
        />
      )}
      {!computer().preview && limit && <Limit limit={limit} />}
      {toggle("interface.show-battery-percentage", "settings-power-show-percentage")}
    </Group>
  );
}
