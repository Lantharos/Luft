import { createMemo, textScale, type Accessor } from "@lantharos/adler";
import { colors, formats, Icon, IconButton, percent, percentPoints, t } from "@luft/porcelain";
import { widgets, type Widget } from "../../src/lib/panels/personalization/appearance/lock/options";
import { change, read } from "../controls";
import { ticker } from "../devices/clock";
import { power } from "../devices/power";

const label = (name: Widget) => t("settings-lock-" + name);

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
            new Intl.DateTimeFormat(formats, {
              hour: "numeric",
              minute: "2-digit",
              hourCycle: read("interface.clock-format") === "12h" ? "h12" : "h23",
            }),
        );
        const day = new Intl.DateTimeFormat(formats, { month: "short", day: "numeric" });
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
          const clock = new Intl.DateTimeFormat(formats, { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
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
    <view class="items-center justify-center flex-col bg-black/30" style={{ width: size, height: size, radius: size * 0.3 }}>
      {content()}
    </view>
  );
}

export function Widgets() {
  const now = ticker();
  const selected = createMemo(() => read<Widget[]>("luft.lock-screen-widgets"));
  const save = (list: Widget[]) => change({ "luft.lock-screen-widgets": list });
  const move = (index: number, delta: number) => {
    const list = selected().slice();
    const item = list.splice(index, 1)[0]!;
    list.splice(index + delta, 0, item);
    save(list);
  };
  return (
    <view class="flex-col">
      {() =>
        selected().map((name, i) => {
          const title = label(name);
          return (
            <view class="items-center gap-3 h-[56px]">
              <WidgetFace name={name} now={now} size={44} />
              <view class="grow min-w-0 truncate">{title}</view>
              <IconButton
                icon="arrow-left"
                label={t("settings-lock-left", { widget: title })}
                disabled={!i}
                onClick={() => move(i, -1)}
              />
              <IconButton
                icon="arrow-right"
                label={t("settings-lock-right", { widget: title })}
                disabled={i === selected().length - 1}
                onClick={() => move(i, 1)}
              />
              <IconButton
                icon="x"
                label={t("settings-lock-remove", { widget: title })}
                onClick={() => save(selected().toSpliced(i, 1))}
              />
            </view>
          );
        })
      }
      {() =>
        selected().length < 4 && (
          <>
            <view
              class="text-[17px] font-semibold mb-2 pl-1"
              style={() => ({ margin: [selected().length ? 16 : 0, 0, 8, 0] })}
              accessibility={{ role: "heading" }}
            >
              {t("settings-lock-add")}
            </view>
            <view class="flex-wrap gap-2">
              {widgets.map((name) => (
                <view
                  class="grow items-center gap-3 rounded-[15px] bg-raised hover:bg-hover p-1.5 pr-4"
                  style={() => ({ width: "45%", minWidth: 210 * textScale(), pressed: { background: colors.selected } })}
                  accessibility={{ role: "button", label: label(name) }}
                  onClick={() => save([...selected(), name])}
                >
                  <WidgetFace name={name} size={42} now={now} />
                  <view class="grow min-w-0 text-sm truncate">{label(name)}</view>
                  <Icon name="plus" size={16} color={colors.muted} />
                </view>
              ))}
            </view>
          </>
        )
      }
    </view>
  );
}
