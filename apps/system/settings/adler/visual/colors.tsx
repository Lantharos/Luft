import { createMemo } from "@lantharos/adler";
import { colors, Icon, IconButton, t } from "@luft/porcelain";
import { change, options, read, row, toggle } from "../controls";
import { chooseColor } from "../lock/color";
import { schedule } from "../devices/clock";
import { Motion } from "./accessibility";
import { showcase } from "./choices";
import { sampleWindows } from "./themes";

const accents = [
  ["settings-appearance-accent-wallpaper", "wallpaper"],
  ["settings-accent-honey", "#ebcd98"],
  ["settings-accent-coral", "#f19780"],
  ["settings-accent-rose", "#e8a6c9"],
  ["settings-accent-iris", "#baa6ff"],
  ["settings-accent-sky", "#88c2fb"],
  ["settings-accent-sea", "#7ad3bf"],
  ["settings-accent-leaf", "#aecf79"],
  ["settings-appearance-accent-white", "white"],
] as const;

function Swatches() {
  const selected = createMemo(() =>
    read("luft.accent") === "custom" ? read<string>("luft.accent-color") : read<string>("luft.accent"),
  );
  const swatches = createMemo(() =>
    accents.some(([, value]) => value === selected())
      ? accents
      : [...accents, ["settings-appearance-accent-custom", selected()] as const],
  );
  return row(
    t("settings-appearance-accent"),
    <view class="items-center gap-1 flex-wrap justify-end" style={{ shrink: 1 }}>
      {() =>
        swatches().map(([id, value]) => {
          const wallpaper = value === "wallpaper";
          const active = () => selected() === value;
          const color = wallpaper ? colors.raised : value === "white" ? "#ffffff" : value;
          return (
            <view
              class="size-8 p-0.5 rounded-full border-[2px] items-center justify-center group"
              style={() => ({ borderColor: active() ? colors.text : "#00000000", pressed: { opacity: 0.72 } })}
              accessibility={() => ({ role: "button", label: t(id), checked: active() })}
              onClick={() =>
                change(
                  wallpaper || value === "white"
                    ? { "luft.accent": value }
                    : { "luft.accent": "custom", "luft.accent-color": value },
                )
              }
            >
              <view
                class="size-6 items-center justify-center rounded-full group-hover:opacity-80"
                style={{ background: color, borderWidth: 1, borderColor: colors.line }}
              >
                {wallpaper ? (
                  <Icon name="image" size={15} />
                ) : (
                  () => active() && <Icon name="check" size={14} color="#202027" />
                )}
              </view>
            </view>
          );
        })
      }
      <IconButton
        icon="plus"
        label={t("settings-appearance-accent-custom")}
        onClick={() =>
          chooseColor(
            read<string>("luft.accent-color") || "#ebcd98",
            (value) => change({ "luft.accent": "custom", "luft.accent-color": value }),
            t("settings-appearance-accent"),
          )
        }
      />
    </view>,
  );
}

const modes = [
  { value: "light", label: "settings-appearance-style-light", icon: "sun" },
  { value: "dark", label: "settings-appearance-style-dark", icon: "sparkles" },
  { value: "auto", label: "settings-appearance-style-auto", icon: "clock" },
] as const;

export function Colors() {
  const dark = () => read("interface.color-scheme") === "prefer-dark";
  const mode = () => (read("luft.dark-schedule") !== "off" ? "auto" : dark() ? "dark" : "light");
  return (
    <>
      {showcase(
        modes,
        mode,
        (next) => {
          if (next === mode()) return;
          change(
            next === "auto"
              ? { "luft.dark-schedule": "sunset" }
              : {
                  "luft.dark-schedule": "off",
                  "interface.color-scheme": next === "dark" ? "prefer-dark" : "default",
                },
          );
        },
        (next, width) => {
          const night = next === "auto" ? dark() : next === "dark";
          const background = night ? (read("luft.pure-black") ? "#000000" : "#1c1c1a") : "#fbfbf9";
          return sampleWindows(width, 160, night, background, read<boolean>("luft.rounded-window-corners"), colors.accent);
        },
      )}
      <view class="flex-col mt-3">
        {() =>
          mode() === "auto" && (
            <>
              {options("luft.dark-schedule", "settings-appearance-schedule", [
                ["sunset", "settings-appearance-schedule-sunset"],
                ["custom", "settings-appearance-schedule-custom"],
              ])}
              {() =>
                read("luft.dark-schedule") === "custom" && [
                  schedule("luft.dark-schedule-from", "settings-appearance-dark-from"),
                  schedule("luft.dark-schedule-to", "settings-appearance-light-from"),
                ]
              }
            </>
          )
        }
        <Swatches />
        {options("luft.rounded-window-corners", "settings-appearance-corners", [
          [true, "settings-appearance-corners-rounded"],
          [false, "settings-appearance-corners-square"],
        ])}
        {() => mode() !== "light" && toggle("luft.pure-black", "settings-appearance-pure-black")}
      </view>
      <Motion />
    </>
  );
}
