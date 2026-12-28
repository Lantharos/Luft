import { levelControl } from "../devices/brightness";
import { schedule, ClockSettings } from "../devices/clock";
import { FORMATS, formatsSample } from "../../src/lib/panels/system/language/region/formats";
import { MonitorLayout } from "./displays";
import { LANGUAGES, bcp47 } from "../../../../../packages/i18n/src/locales";
import { feed, post, outputs } from "@lantharos/adler";
import { language, Switch, t } from "@luft/porcelain";
import { adjust, change, Group, heading, options, read, row, select, stepper, toggle } from "../controls";
import { Desktop } from "../visual/desktop";
import { Hardware, Peripherals, duration, power } from "../devices/power";
import { computer, info, picker } from "./shared";

const percent = (v: number) => v + "%";
const delay = (seconds: number) => (seconds ? duration(seconds) : t("settings-power-never"));

export function Displays() {
  return (
    <>
      <MonitorLayout
        fallback={() => (
          <view class="gap-3">
            {() =>
              outputs().map((display, index) => (
                <view class="grow w-0 flex-col gap-3">
                  <view class="items-center justify-center h-[198px] flex-col gap-2">
                    <view
                      class="p-1.5 bg-[#24242a] rounded-[12px]"
                      style={{
                        maxWidth: "90%",
                        width: Math.min(260, (136 * display.width) / display.height),
                        height: 136,
                        boxShadow: { y: 4, blur: 12, color: "#00000033" },
                      }}
                    >
                      <Desktop compact />
                    </view>
                    <view class="font-semibold text-sm truncate" style={{ maxWidth: "90%" }}>
                      {display.description || display.name || t("settings-adler-display-number", { number: index + 1 })}
                    </view>
                    <view class="text-sm text-muted">{display.width + " × " + display.height}</view>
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

function sleep(battery: boolean) {
  const key = "power.sleep-inactive-" + (battery ? "battery" : "ac") + "-";
  const name = battery
    ? "settings-power-suspend-battery"
    : power()?.battery
      ? "settings-power-suspend-plugged-in"
      : "settings-power-suspend-inactive";
  return stepper(
    name,
    () => (read(key + "type") === "suspend" ? read<number>(key + "timeout") : 0),
    (v) => change(v ? { [key + "type"]: "suspend", [key + "timeout"]: v } : { [key + "type"]: "nothing" }),
    0,
    7200,
    300,
    delay,
  );
}

export function Power() {
  return (
    <>
      <Hardware />
      {() => power()?.battery && toggle("interface.show-battery-percentage", "settings-power-show-percentage")}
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
      {heading("settings-power-more")}
      <Group>
        {toggle("power.idle-dim", "settings-power-dim")}
        {() => read("power.idle-dim") === true && adjust("power.idle-brightness", "settings-adler-dim", 0, 100, 5, percent)}
        {adjust("session.idle-delay", "settings-power-screen-off", 0, 3600, 60, delay)}
        {() => sleep(false)}
        {() => power()?.battery && sleep(true)}
        {options("power.power-button-action", "settings-power-button", [
          ["suspend", "settings-power-button-suspend"],
          ["interactive", "settings-power-button-ask"],
          ["nothing", "settings-power-button-nothing"],
        ])}
      </Group>
      <Peripherals />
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
  return (
    <>
      <ClockSettings locale={() => bcp47(region() || selected()) ?? language} />
      <Group>
        {computer().preview || computer().language
          ? info("settings-region-language", available.find((item) => item.id === selected())?.label ?? selected())
          : picker(t("settings-region-language"), available, selected, (next) => post("settings.language", next))}
        {() => updated() && <view class="text-muted text-sm">{t("settings-region-language-next-sign-in")}</view>}
        {picker(t("settings-region-formats"), formats, region, (value) => change({ "locale.region": value }))}
        <view class="text-sm text-muted">
          {() =>
            region()
              ? t("settings-region-formats-next-sign-in", { sample: formatsSample(region()) })
              : formatsSample(selected())
          }
        </view>
      </Group>
      {heading("settings-datetime-clock")}
      <Group>
        {options("interface.clock-format", "settings-datetime-time-format", [
          ["24h", "settings-datetime-format-24h"],
          ["12h", "settings-datetime-format-12h"],
        ])}
        {toggle("interface.clock-show-seconds", "settings-datetime-seconds")}
        {toggle("interface.clock-show-weekday", "settings-datetime-weekday")}
        {select("luft.week-start", "settings-datetime-week-start", ["automatic", "monday", "sunday"])}
      </Group>
    </>
  );
}
