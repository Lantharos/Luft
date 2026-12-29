import { colors } from "@luft/porcelain";
import { change, Group, options, read, toggle } from "../controls";
import { schedule } from "../devices/clock";
import { Accent } from "./accent";
import { showcase } from "./choices";
import { sampleWindows } from "./themes";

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
          return sampleWindows(
            width,
            160,
            night,
            background,
            read<boolean>("luft.rounded-window-corners"),
            colors.accent,
          );
        },
      )}
      <Group spaced>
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
        <Accent />
        {options("luft.rounded-window-corners", "settings-appearance-corners", [
          [true, "settings-appearance-corners-rounded"],
          [false, "settings-appearance-corners-square"],
        ])}
        {() => mode() !== "light" && toggle("luft.pure-black", "settings-appearance-pure-black")}
      </Group>
    </>
  );
}
