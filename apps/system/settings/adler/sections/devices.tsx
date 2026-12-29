import { dropdown } from "../devices/dropdown";
import { more } from "./dashboard";
import { choices, valueCard } from "../devices/tiles";
import { tile } from "../visual/choices";
import { levelControl } from "../devices/brightness";
import { schedule, ClockSettings, ticker } from "../devices/clock";
import { FORMATS, formatsSample } from "../../src/lib/panels/system/language/region/formats";
import { MonitorLayout } from "./displays";
import { LANGUAGES, bcp47 } from "../../../../../packages/i18n/src/locales";
import { feed, post, outputs, createMemo } from "@lantharos/adler";
import { colors, Icon, language, Switch, t } from "@luft/porcelain";
import { adjust, change, heading, options, read, row, toggle } from "../controls";
import { Hardware, Peripherals, duration, power } from "../devices/power";
import { computer, chooseOption } from "./shared";

const percent = (v: number) => v + "%";
const delay = (seconds: number) => (seconds ? duration(seconds) : t("settings-power-never"));

export function Displays() {
  return (
    <>
      <MonitorLayout
        fallback={() => (
          <view class="gap-3 items-center bg-raised h-[256px] rounded-[22px] px-6">
            {() =>
              outputs().map((display, index) => (
                <view class="grow w-0 justify-center">
                  <view
                    class="items-center justify-center flex-col gap-1 bg-hover rounded-[12px] px-3"
                    style={() => ({
                      maxWidth: "100%",
                      width: (176 * display.width) / display.height,
                      height: 176,
                      borderWidth: 2,
                      borderColor: index === 0 ? colors.accent : colors.selected,
                    })}
                  >
                    <view class="text-[13px] font-medium truncate">
                      {display.description || display.name || t("settings-adler-display-number", { number: index + 1 })}
                    </view>
                    <view class="text-[13px] text-muted">{display.width + " × " + display.height}</view>
                  </view>
                </view>
              ))
            }
          </view>
        )}
      />
      {heading(
        "settings-display-night-light",
        <Switch
          label={t("settings-display-night-light")}
          checked={() => read<boolean>("night.enabled")}
          onChange={(on) => change({ "night.enabled": on })}
        />,
      )}
      <view class="flex-col px-1.5">
        {() =>
          read("night.enabled") && (
            <>
              {row(
                t("settings-display-night-light-warmth"),
                levelControl(
                  t("settings-display-night-light-warmth"),
                  () => (4700 - read<number>("night.temperature")) / 3000,
                  (amount) => change({ "night.temperature": Math.round(4700 - 3000 * amount) }),
                ),
              )}
              {options("night.schedule-automatic", "settings-display-night-light-schedule", [
                [true, "settings-display-night-light-automatic"],
                [false, "settings-display-night-light-custom"],
              ])}
              {() =>
                !read("night.schedule-automatic") && [
                  schedule("night.schedule-from", "settings-display-night-light-from"),
                  schedule("night.schedule-to", "settings-display-night-light-to"),
                ]
              }
            </>
          )
        }
      </view>
    </>
  );
}

function delayCard(id: string, icon: string, current: () => number, max: number, step: number, set: (value: number) => void) {
  const options = () =>
    Array.from({ length: max / step + 1 }, (_, index) => ({ id: index * step, label: delay(index * step) }));
  const values = options();
  if (!values.some((item) => item.id === current())) values.push({ id: current(), label: delay(current()) });
  return (
    <view class="grow w-0 gap-3 flex-col p-[18px] bg-raised rounded-[22px]" style={{ minWidth: 176 }}>
      <view class="gap-2 items-center">
        <Icon name={icon} size={15} color={colors.muted} />
        <view class="grow min-w-0 text-[13px] text-muted truncate">{t(id)}</view>
      </view>
      {dropdown(t(id), values, current, set, true)}
    </view>
  );
}

function sleep(battery: boolean) {
  const key = "power.sleep-inactive-" + (battery ? "battery" : "ac") + "-";
  const name = battery
    ? "settings-power-suspend-battery"
    : power()?.battery
      ? "settings-power-suspend-plugged-in"
      : "settings-power-suspend-inactive";
  return delayCard(
    name,
    battery ? "battery-medium" : "hourglass",
    () => (read(key + "type") === "suspend" ? read<number>(key + "timeout") : 0),
    7200,
    300,
    (v) => change(v ? { [key + "type"]: "suspend", [key + "timeout"]: v } : { [key + "type"]: "nothing" }),
  );
}

export function Power() {
  return (
    <>
      <Hardware />
      {() => power()?.battery && toggle("interface.show-battery-percentage", "settings-power-show-percentage")}
      <Peripherals />
      <view class="gap-2 flex-wrap mt-7">
        {delayCard(
          "settings-power-screen-off",
          "monitor",
          () => read<number>("session.idle-delay"),
          3600,
          60,
          (v) => change({ "session.idle-delay": v }),
        )}
        {() => sleep(false)}
        {() => power()?.battery && sleep(true)}
      </view>
      {more("settings-power-more", () => (
        <view class="flex-col">
          {() =>
            power()?.battery &&
            (power()?.profiles?.available.length ?? 0) > 1 && (
              <>
                {toggle("power.power-saver-profile-on-low-battery", "settings-power-saver-low-battery")}
                {() =>
                  read("power.power-saver-profile-on-low-battery") === true &&
                  adjust("power.power-saver-battery-level", "settings-power-saver-level", 20, 50, 5, percent)
                }
              </>
            )
          }
          {toggle("power.idle-dim", "settings-power-dim")}
          {() => read("power.idle-dim") === true && adjust("power.idle-brightness", "settings-adler-dim", 0, 100, 5, percent)}
          {options("power.power-button-action", "settings-power-button", [
            ["suspend", "settings-power-button-suspend"],
            ["interactive", "settings-power-button-ask"],
            ["nothing", "settings-power-button-nothing"],
          ])}
        </view>
      ))}
    </>
  );
}

export function Language() {
  const updated = feed<string>("settings.language");
  const selected = () =>
    computer().language ?? updated() ?? LANGUAGES.find((item) => item.tag === language)?.posix ?? LANGUAGES[0].posix;
  const available = LANGUAGES.map((item) => ({ id: item.posix, label: item.name }));
  const names = new Intl.DisplayNames(language, { type: "language" });
  const formats = [
    { id: "", label: t("settings-region-formats-language") },
    ...FORMATS.map((id) => ({ id, label: names.of(bcp47(id)!) ?? id })).sort((a, b) => a.label.localeCompare(b.label)),
  ];
  const region = () => read<string>("locale.region");
  const locale = () => bcp47(region() || selected()) ?? language;
  const weekday = createMemo(() => new Intl.DateTimeFormat(locale(), { weekday: "narrow", timeZone: "UTC" }));
  const now = ticker();
  const clock = feed<{ timezone: string } | null>("settings.clock");
  const taskbar = createMemo(
    () =>
      new Intl.DateTimeFormat(locale(), {
        weekday: read("interface.clock-show-weekday") ? "short" : undefined,
        hour: "numeric",
        minute: "2-digit",
        second: read("interface.clock-show-seconds") ? "2-digit" : undefined,
        hourCycle: read("interface.clock-format") === "12h" ? "h12" : "h23",
        timeZone: clock()?.timezone,
      }),
  );
  const minute = createMemo(() => Math.floor(now() / 60000) * 60000);
  return (
    <>
      <ClockSettings locale={locale} now={now} />
      <view class="gap-3 flex-wrap mt-5">
        {valueCard(
          "settings-region-language",
          "languages",
          () => available.find((item) => item.id === selected())?.label ?? selected(),
          computer().preview || computer().language
            ? undefined
            : () => chooseOption(t("settings-region-language"), available, selected, (next) => post("settings.language", next)),
          () => t(updated() ? "settings-region-language-next-sign-in" : "settings-region-language-description"),
        )}
        {valueCard(
          "settings-region-formats",
          "ruler",
          () => formats.find((item) => item.id === region())?.label ?? region(),
          () => chooseOption(t("settings-region-formats"), formats, region, (value) => change({ "locale.region": value })),
          () =>
            region()
              ? t("settings-region-formats-next-sign-in", { sample: formatsSample(region()) })
              : formatsSample(selected()),
        )}
      </view>
      <view class="gap-6 flex-wrap">
        <view class="flex-col w-0 grow" style={{ minWidth: 215 }}>
          {choices(
            "settings-datetime-time-format",
            ["24h", "12h"].map((id) => ({ id, label: t("settings-datetime-format-" + id) })),
            () => read<string>("interface.clock-format"),
            (id) => change({ "interface.clock-format": id }),
            (id) => (
              <view class="text-[18px] font-semibold tabular-nums">
                {() =>
                  new Intl.DateTimeFormat(locale(), {
                    hour: "numeric",
                    minute: "2-digit",
                    hourCycle: id === "12h" ? "h12" : "h23",
                    timeZone: clock()?.timezone,
                  }).format(minute())
                }
              </view>
            ),
          )}
        </view>
        <view class="flex-col w-0" style={{ minWidth: 310, grow: 1.5 }}>
          {choices(
            "settings-datetime-week-start",
            ["automatic", "monday", "sunday"].map((id) => ({ id, label: t("settings-datetime-week-start-" + id) })),
            () => read<string>("luft.week-start"),
            (id) => change({ "luft.week-start": id }),
            (id) => () => {
              const start = id === "automatic" ? new Intl.Locale(locale()).getWeekInfo().firstDay % 7 : id === "monday" ? 1 : 0;
              const format = weekday();
              return (
                <view class="text-[11px] font-medium">
                  {Array.from({ length: 7 }, (_, i) => (
                    <view
                      class="size-[15px] items-center justify-center rounded-full"
                      style={{ background: i === 0 ? colors.selected : undefined }}
                    >
                      {format.format(Date.UTC(2023, 0, 1 + start + i))}
                    </view>
                  ))}
                </view>
              );
            },
          )}
        </view>
      </view>
      {heading("settings-datetime-clock")}
      <view class="gap-3 flex-wrap">
        <view
          class="w-0 grow items-center justify-end px-5 rounded-[18px] bg-raised text-sm font-medium tabular-nums"
          style={{ minWidth: 160, minHeight: 60 }}
        >
          {() => taskbar().format(now())}
        </view>
        {tile("interface.clock-show-seconds", "settings-datetime-seconds", "clock")}
        {tile("interface.clock-show-weekday", "settings-datetime-weekday", "calendar")}
      </view>
    </>
  );
}
