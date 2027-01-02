import { colors, duration, FigureTile, Icon, t, Tiles, type PlainMessageId } from "@lantharos/kontur";
import type { BatteryInfo, BatterySample } from "../commands.ts";
import { count, decimal, percent, share, wattHours, watts } from "../format.ts";
import { byId, latest } from "../monitor/monitor.ts";
import { Reading } from "./parts/reading.tsx";
import type { Resource } from "./resource.ts";

const LOW = 15;
const states: Partial<Record<string, PlainMessageId>> = {
  Charging: "barometer-battery-state-charging",
  Discharging: "barometer-battery-state-discharging",
  Full: "barometer-battery-state-full",
  "Not charging": "barometer-battery-state-not-charging",
};
const stateOf = ({ state }: BatterySample) => (states[state] ? t(states[state]) : state);

/** The battery itself, filled as far as it is charged. */
function Cell({ now }: { now: () => BatterySample | undefined }) {
  const charge = () => now()?.charge ?? 0;
  const charging = () => now()?.state === "Charging";
  const left = () => {
    const seconds = now()?.secondsLeft;
    if (!seconds) return now() ? stateOf(now()!) : "";
    return t(charging() ? "barometer-battery-until-full" : "barometer-battery-remaining", {
      duration: duration(seconds),
    });
  };
  return (
    <view class="items-center gap-1.5">
      <view class="grow rounded-dialog bg-raised overflow-hidden" style={{ height: 156 }}>
        <view
          class="absolute left-0 top-0 h-full"
          style={() => ({
            width: `${charge()}%`,
            background: charge() <= LOW && !charging() ? colors.dangerFill : colors.accent,
            opacity: 0.32,
            settle: "smooth",
          })}
        />
        <view class="grow flex-col justify-between px-5 pt-4 pb-4">
          <view class="items-center gap-2">
            <view class="text-page font-semibold tabular-nums">{() => percent(charge())}</view>
            {() => charging() && <Icon name="zap" size={20} />}
          </view>
          <view class="text-body">{left}</view>
        </view>
      </view>
      <view class="rounded-full bg-selected" style={{ width: 6, height: 52 }} />
    </view>
  );
}

function Page({ info }: { info: BatteryInfo }) {
  const now = () => byId(latest()?.batteries, info.id);
  const health = () => {
    const full = now()?.energyFull;
    const design = now()?.energyDesign;
    return full && design ? share(full, design) : null;
  };
  return (
    <view class="flex-col gap-2">
      <Cell now={now} />
      <Tiles>
        <Reading
          label={t("barometer-battery-charge")}
          value={() => (now()?.energy ? wattHours(now()!.energy!) : percent(now()?.charge))}
          detail={() => now()?.energyFull && t("barometer-of", { total: wattHours(now()!.energyFull!) })}
          lines={[{ value: ({ batteries }) => byId(batteries, info.id)?.charge }]}
          most={100}
        />
        <Reading
          label={t("barometer-gpu-power")}
          value={() => (now()?.power == null ? "–" : watts(now()!.power!))}
          lines={[{ value: ({ batteries }) => byId(batteries, info.id)?.power }]}
          floor={5}
        />
      </Tiles>
      <Tiles>
        <FigureTile
          icon="heart"
          label={t("barometer-battery-health")}
          value={() => percent(health())}
          detail={t("barometer-battery-health-detail")}
          fraction={() => (health() ?? 0) / 100}
        />
        <FigureTile
          icon="refresh-cw"
          label={t("barometer-battery-cycles")}
          value={() => (now()?.cycles ? count(now()!.cycles!) : "–")}
        />
      </Tiles>
    </view>
  );
}

export const battery = (info: BatteryInfo, several: boolean): Resource => ({
  id: info.id,
  title: several ? t("barometer-battery-named", { name: info.name }) : t("barometer-battery-title"),
  icon: "battery-medium",
  summary: ({ batteries }) => percent(byId(batteries, info.id)?.charge),
  history: { lines: [{ value: ({ batteries }) => byId(batteries, info.id)?.charge }], most: 100 },
  page: () => <Page info={info} />,
  facts: () => {
    const now = byId(latest()?.batteries, info.id);
    return [
      [t("barometer-battery-status"), now && stateOf(now)],
      [t("barometer-battery-energy-design"), now?.energyDesign && wattHours(now.energyDesign)],
      [t("barometer-battery-voltage"), now?.voltage && `${decimal(now.voltage, 1)} V`],
      [t("barometer-battery-technology"), info.technology],
      [t("barometer-manufacturer"), info.manufacturer],
      [t("barometer-model"), info.model],
    ];
  },
});
