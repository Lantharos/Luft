import { MonitorLayout } from "./displays";
import { LANGUAGES, bcp47 } from "../../../../../packages/i18n/src/locales";
import { feed, post, outputs } from "@lantharos/adler";
import { language, t } from "@luft/porcelain";
import { adjust, change, heading, options, read, select, stepper, toggle } from "../controls";
import { Desktop } from "../wallpaper";
import { Profiles } from "./services";
import { computer, Feature, info, picker } from "./shared";

const percent = (v: number) => v + "%";
export const clock = (v: number) => [Math.floor(v), Math.round((v % 1) * 60)].map((v) => String(v).padStart(2, "0")).join(":");
const delay = (seconds: number) =>
  seconds ? t("settings-power-duration-minutes", { minutes: seconds / 60 }) : t("settings-power-never");

export function Displays() {
  return (
    <>
      <MonitorLayout
        fallback={() => (
          <view class="gap-3">
            {() =>
              outputs().map((display, index) => (
                <view class="grow w-0 flex-col gap-3">
                  <view class="items-center justify-center h-[198px] bg-raised rounded-[18px] flex-col gap-2">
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
      {heading("settings-display-night-light")}
      {toggle("night.enabled", "settings-display-night-light")}
      {adjust("night.temperature", "settings-display-night-light-warmth", 1700, 4700, 100, (v) => v + " K")}
      {options("night.schedule-automatic", "settings-display-night-light-schedule", [
        [true, "settings-display-night-light-automatic"],
        [false, "settings-display-night-light-custom"],
      ])}
      {() =>
        !read("night.schedule-automatic") && [
          adjust("night.schedule-from", "settings-display-night-light-from", 0, 23.5, 0.5, clock),
          adjust("night.schedule-to", "settings-display-night-light-to", 0, 23.5, 0.5, clock),
        ]
      }
    </>
  );
}

function sleep(battery: boolean) {
  const key = "power.sleep-inactive-" + (battery ? "battery" : "ac") + "-";
  const name = battery ? "settings-power-suspend-battery" : "settings-power-suspend-plugged-in";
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
      <Profiles />
      {toggle("interface.show-battery-percentage", "settings-power-show-percentage")}
      {toggle("power.power-saver-profile-on-low-battery", "settings-power-saver-low-battery")}
      {() =>
        read("power.power-saver-profile-on-low-battery") === true &&
        adjust("power.power-saver-battery-level", "settings-power-saver-level", 20, 50, 5, percent)
      }
      {heading("settings-power-more")}
      {toggle("power.idle-dim", "settings-power-dim")}
      {() => read("power.idle-dim") === true && adjust("power.idle-brightness", "settings-adler-dim", 0, 100, 5, percent)}
      {adjust("session.idle-delay", "settings-power-screen-off", 0, 3600, 60, delay)}
      {sleep(false)}
      {sleep(true)}
      {options("power.power-button-action", "settings-power-button", [
        ["suspend", "settings-power-button-suspend"],
        ["interactive", "settings-power-button-ask"],
        ["nothing", "settings-power-button-nothing"],
      ])}
    </>
  );
}

export function Language() {
  const date = new Date();
  const updated = feed<string>("settings.language");
  const selected = () =>
    computer().language ?? updated() ?? LANGUAGES.find((item) => item.tag === language)?.posix ?? LANGUAGES[0].posix;
  const available = LANGUAGES.map((item) => ({ id: item.posix, label: item.name }));
  const names = new Intl.DisplayNames(language, { type: "language" });
  const formats = [
    { id: "", label: t("settings-region-formats-language") },
    ...[
      ...new Set([
        ...available.map((item) => item.id),
        ...[
          "en_GB",
          "en_IE",
          "ca_AD",
          "de_AT",
          "de_CH",
          "es_MX",
          "es_AR",
          "es_CO",
          "es_CL",
          "fr_BE",
          "fr_CH",
          "fr_LU",
          "fr_CA",
          "it_CH",
          "nl_BE",
          "sq_MK",
          "sv_FI",
          "el_CY",
          "sr_ME",
        ].map((code) => code + ".UTF-8"),
      ]),
    ]
      .map((id) => ({ id, label: names.of(bcp47(id)!) ?? id }))
      .sort((a, b) => a.label.localeCompare(b.label)),
  ];
  const region = () => read<string>("locale.region");
  return (
    <>
      <Feature
        title={() => new Intl.DateTimeFormat(bcp47(region() || selected()) ?? language, { dateStyle: "full" }).format(date)}
        description={Intl.DateTimeFormat().resolvedOptions().timeZone}
        icon="clock"
      />
      {computer().preview || computer().language
        ? info("settings-region-language", available.find((item) => item.id === selected())?.label ?? selected())
        : picker(t("settings-region-language"), "languages", available, selected, (next) => post("settings.language", next))}
      {() => updated() && <view class="text-muted text-sm">{t("settings-region-language-next-sign-in")}</view>}
      {picker(t("settings-region-formats"), "globe", formats, region, (value) => change({ "locale.region": value }))}
      {heading("settings-datetime-clock")}
      {options("interface.clock-format", "settings-datetime-time-format", [
        ["24h", "settings-datetime-format-24h"],
        ["12h", "settings-datetime-format-12h"],
      ])}
      {toggle("interface.clock-show-seconds", "settings-datetime-seconds")}
      {toggle("interface.clock-show-weekday", "settings-datetime-weekday")}
      {select("luft.week-start", "settings-datetime-week-start", ["automatic", "monday", "sunday"])}
    </>
  );
}
