import { createMemo, type Accessor } from "@lantharos/adler";
import { formats, Icon, percent, percentPoints } from "@lantharos/kontur";
import { power } from "../../commands";
import { read } from "../../shared/settings";
import type { Widget } from "./options";

function Analog({ now, size }: { now: Accessor<number>; size: number }) {
  const diameter = Math.round(size * 0.73);
  const hand = (length: number, fraction: () => number) => (
    <view class="absolute inset-0 justify-center" style={() => ({ rotate: fraction() * 360 })}>
      <view
        class="rounded-full bg-white"
        style={{ width: Math.max(1, size * 0.035), height: length, margin: [diameter / 2 - length, 0, 0, 0] }}
      />
    </view>
  );
  const time = createMemo(() => new Date(now()));
  return (
    <view class="rounded-full border border-white/50" style={{ width: diameter, height: diameter }}>
      {hand(size * 0.2, () => (time().getHours() + time().getMinutes() / 60) / 12)}
      {hand(size * 0.3, () => time().getMinutes() / 60)}
    </view>
  );
}

export function WidgetFace({ name, size, now }: { name: Widget; size: number; now: Accessor<number> }) {
  const fontSize = Math.round(size * 0.21);
  function content() {
    switch (name) {
      case "digital-clock": {
        const clock = createMemo(
          () =>
            new Intl.DateTimeFormat(formats(), {
              hour: "numeric",
              minute: "2-digit",
              hourCycle: read("interface.clock-format") === "12h" ? "h12" : "h23",
            }),
        );
        const day = new Intl.DateTimeFormat(formats(), { month: "short", day: "numeric" });
        return (
          <>
            <view class="font-semibold text-white" style={{ fontSize }}>
              {() => clock().format(now())}
            </view>
            <view class="text-white/75" style={{ fontSize: fontSize * 0.75 }}>
              {() => day.format(now())}
            </view>
          </>
        );
      }
      case "analog-clock":
        return <Analog now={now} size={size} />;
      case "world-clocks":
        return ["Europe/Berlin", "America/New_York", "Asia/Tokyo"].map((timeZone) => {
          const clock = new Intl.DateTimeFormat(formats(), {
            timeZone,
            hour: "2-digit",
            minute: "2-digit",
            hourCycle: "h23",
          });
          return (
            <view class="text-white tabular-nums" style={{ fontSize: fontSize * 0.82 }}>
              {() => clock.format(now())}
            </view>
          );
        });
      case "moon-phase": {
        const phase = () => ((now() - Date.UTC(2000, 0, 6, 18, 14)) / 86400000 / 29.530588853) % 1;
        const moons = Array.from("🌑🌒🌓🌔🌕🌖🌗🌘");
        return (
          <>
            <view style={{ fontSize: size * 0.38 }}>{() => moons[Math.round(phase() * 8) % 8]}</view>
            <view class="text-white" style={{ fontSize }}>
              {() => percent(0.5 - 0.5 * Math.cos(phase() * 2 * Math.PI))}
            </view>
          </>
        );
      }
      case "battery":
        return (
          <>
            <Icon name="battery-medium" size={Math.round(size * 0.46)} color="#ffffff" />
            {() =>
              power()?.battery && (
                <view class="text-white" style={{ fontSize }}>
                  {percentPoints(power()!.battery!.level)}
                </view>
              )
            }
          </>
        );
      default:
        return <Icon name={name === "weather" ? "cloud-sun" : "sun"} size={Math.round(size * 0.5)} color="#ffffff" />;
    }
  }
  return (
    <view
      class="items-center justify-center flex-col bg-black/30"
      style={{ width: size, height: size, radius: size * 0.3 }}
    >
      {content()}
    </view>
  );
}
