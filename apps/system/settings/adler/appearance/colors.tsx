import { createSignal } from "@lantharos/adler";
import { colors, Group, OptionTile, Sections, SelectRow, t, Tiles } from "@luft/kontur";
import { chooseColor, ColorRow } from "../shared/color";
import { change, options, read, toggle } from "../shared/controls";
import { timeRow } from "../language/time";
import { Scene } from "./sample";
import { SampleWindows } from "./windows";

const HEIGHT = 124;
const FIRST_COLOR = "#3584e4";
const modes = ["light", "dark", "auto"] as const;
type Mode = (typeof modes)[number];

const mode = (): Mode => {
  if (read("luft.dark-schedule") !== "off") return "auto";
  return read("interface.color-scheme") === "prefer-dark" ? "dark" : "light";
};

function Style({ mode }: { mode: Mode }) {
  const [width, resize] = createSignal(0);
  const windows = (dark: boolean) => () => (
    <SampleWindows
      width={width()}
      height={HEIGHT}
      dark={dark}
      background={dark ? (read("luft.pure-black") ? "#000000" : "#1c1c1a") : "#fbfbf9"}
      rounded={read<boolean>("luft.rounded-window-corners")}
      accent={colors.accent}
    />
  );
  return (
    <Scene height={HEIGHT}>
      <view class="absolute inset-0" onLayout={resize}>
        {windows(mode === "dark")}
      </view>
      {mode === "auto" && (
        <view class="absolute right-0 top-0 bottom-0 overflow-hidden" style={{ width: "50%" }}>
          <view class="absolute top-0 bottom-0 right-0" style={() => ({ width: width() })}>
            {windows(true)}
          </view>
        </view>
      )}
    </Scene>
  );
}

function Accent() {
  const chosen = () => read<string>("luft.accent-color");
  const pick = () =>
    chooseColor(t("settings-appearance-accent"), chosen() || FIRST_COLOR, (color) =>
      change({ "luft.accent": "custom", "luft.accent-color": color }),
    );
  return (
    <>
      <SelectRow
        label={t("settings-appearance-accent")}
        current={() => read<string>("luft.accent")}
        options={["wallpaper", "white", "custom"].map((id) => [id, t("settings-appearance-accent-" + id)] as const)}
        choose={(accent) => (accent === "custom" && !chosen() ? pick() : change({ "luft.accent": accent }))}
      />
      {() =>
        read("luft.accent") === "custom" && (
          <ColorRow color={chosen} onClick={pick} />
        )
      }
    </>
  );
}

export function Colors() {
  const choose = (next: Mode) => {
    if (next === mode()) return;
    change(
      next === "auto"
        ? { "luft.dark-schedule": "sunset" }
        : { "luft.dark-schedule": "off", "interface.color-scheme": next === "dark" ? "prefer-dark" : "default" },
    );
  };
  return (
    <Sections>
      <Tiles columns={3} narrowest={150}>
        {modes.map((id) => (
          <OptionTile
            framed
            label={t("settings-appearance-style-" + id)}
            selected={() => mode() === id}
            onClick={() => choose(id)}
          >
            <Style mode={id} />
          </OptionTile>
        ))}
      </Tiles>
      <Group>
        {() =>
          mode() === "auto" &&
          options("luft.dark-schedule", "settings-appearance-schedule", [
            ["sunset", "settings-appearance-schedule-sunset"],
            ["custom", "settings-appearance-schedule-custom"],
          ])
        }
        {() =>
          read("luft.dark-schedule") === "custom" && [
            timeRow("luft.dark-schedule-from", "settings-appearance-dark-from"),
            timeRow("luft.dark-schedule-to", "settings-appearance-light-from"),
          ]
        }
        <Accent />
        {options("luft.rounded-window-corners", "settings-appearance-corners", [
          [true, "settings-appearance-corners-rounded"],
          [false, "settings-appearance-corners-square"],
        ])}
        {() => mode() !== "light" && toggle("luft.pure-black", "settings-appearance-pure-black")}
      </Group>
    </Sections>
  );
}
