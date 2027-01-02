import { createSignal, type Accessor } from "@lantharos/adler";
import { feed } from "@lantharos/adler/shell";
import { colors, FigureTile, formats, Icon, language, NavTile, percentPoints, Spread, t, ToggleTile } from "@lantharos/kontur";
import { createTask } from "../../shared/bridge";
import { toggleTile } from "../../shared/controls";
import { computer } from "../../shared/system";
import type { Battery, ChargeLimit } from "./types";
import { duration } from "./duration";

const LOW = 10;
const SAMPLES = 36;
const CHART = 64;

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

/** How full the battery is, how long that lasts, and how it got there. */
function Level({ battery }: { battery: Accessor<Battery> }) {
  const history = feed<number[] | null>("settings.history");
  const low = () => battery().charge === "discharging" && battery().level <= LOW;
  const fill = () => (low() ? colors.danger : colors.accent);
  return (
    <view class="grow flex-col justify-between gap-5 p-5 rounded-group bg-raised">
      <view class="items-center gap-5">
        <view class="grow min-w-0 flex-col">
          <view class="font-semibold tabular-nums" style={{ fontSize: 44 }}>
            {() => percentPoints(battery().level)}
          </view>
          <view class="text-body text-muted">{() => status(battery())}</view>
        </view>
        <view class="shrink-0 items-center gap-[3px]">
          <view class="w-[116px] h-[60px] p-1 rounded-group" style={{ borderWidth: 3, borderColor: colors.selected }}>
            <view
              class="h-full rounded-small items-center justify-center"
              style={() => ({ width: `${battery().level}%`, background: fill() })}
            />
          </view>
          <view class="w-[5px] h-5 rounded-full bg-selected" />
          {() =>
            battery().charge === "charging" && (
              <view class="absolute inset-0 items-center justify-center">
                <Icon name="zap" size={26} color={battery().level > 45 ? colors.accentText : colors.text} />
              </view>
            )
          }
        </view>
      </view>
      {() => {
        const samples = history();
        if (!samples || samples.length < 2) return;
        return (
          <view class="items-end gap-1" style={{ height: CHART }}>
            {samples.slice(-SAMPLES).map((level) => (
              <view
                class="w-0 grow bg-selected"
                style={{ radius: 3, height: Math.max(3, (Math.min(100, level) / 100) * CHART) }}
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
    return (
      <NavTile icon="battery-charging" label={label} value={t("settings-power-limit-applied", { level: percentPoints(limit.applied!) })} />
    );
  return (
    <ToggleTile
      icon="battery-charging"
      label={label}
      detail={() => (failed() ? t("settings-power-limit-failed") : limitDetail(limit))}
      checked={() => limit.enabled}
      disabled={busy}
      onChange={(enabled) => {
        fail(false);
        start("limit", { enabled }, undefined, () => fail(true));
      }}
    />
  );
}

function Health({ battery: { capacity, cycles } }: { battery: Battery }) {
  const counted =
    cycles.length > 0 &&
    t("settings-power-cycles", {
      count: cycles.at(-1)!,
      cycles: new Intl.ListFormat(language()).format(cycles.map((count) => count.toLocaleString(formats()))),
    });
  if (!capacity) return <FigureTile icon="heart" label={t("settings-power-health")} value={counted || ""} />;
  const wear = t("settings-power-capacity", { full: wattHours(capacity.full), design: wattHours(capacity.design) });
  return (
    <FigureTile
      icon="heart"
      label={t("settings-power-health")}
      value={percentPoints(Math.min(100, (100 * capacity.full) / capacity.design))}
      detail={[wear, counted].filter(Boolean).join(" · ")}
    />
  );
}

export function BatteryOverview({ battery }: { battery: Accessor<Battery> }) {
  return (
    <Spread share={0.6}>
      <Level battery={battery} />
      {() => (battery().capacity || battery().cycles.length > 0) && <Health battery={battery()} />}
      {() => {
        const { limit } = battery();
        return !computer().preview && limit && (limit.adjustable || limit.applied !== null) && <Limit limit={limit} />;
      }}
      {toggleTile("interface.show-battery-percentage", "settings-power-show-percentage", "battery-medium")}
    </Spread>
  );
}
