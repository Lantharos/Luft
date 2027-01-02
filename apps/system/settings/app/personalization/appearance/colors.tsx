import { createSignal } from "@lantharos/adler";
import { colors, OptionTile, PictureTile, Sections, t, Tiles } from "@lantharos/kontur";
import { chooseColor, EditColor, OwnSwatch, Swatch } from "../../shared/color";
import { optionsTile, toggleTile } from "../../shared/controls";
import { change, read } from "../../shared/settings";
import { timeTile } from "../../system/language/time";
import { Backdrop } from "../wallpaper/current";
import { Scene } from "./sample";
import { SampleWindows } from "./windows";

const FIRST_COLOR = "#3584e4";
const modes = ["light", "dark", "auto"] as const;
export type Mode = (typeof modes)[number];

export const mode = (): Mode => {
  if (read("luft.dark-schedule") !== "off") return "auto";
  return read("interface.color-scheme") === "prefer-dark" ? "dark" : "light";
};

/** Windows the way a style would make them. */
export function Style({ mode, height = 124 }: { mode: Mode; height?: number }) {
  const [width, resize] = createSignal(0);
  const windows = (dark: boolean) => () => (
    <SampleWindows
      width={width()}
      height={height}
      dark={dark}
      background={dark ? (read("luft.pure-black") ? "#000000" : "#1c1c1a") : "#fbfbf9"}
      rounded={read("luft.rounded-window-corners")}
      accent={colors.accent}
    />
  );
  return (
    <Scene height={height}>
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
  const chosen = () => read("luft.accent-color");
  const pick = () =>
    chooseColor(t("settings-appearance-accent"), chosen() || FIRST_COLOR, (color) =>
      change({ "luft.accent": "custom", "luft.accent-color": color }),
    );
  return (
    <PictureTile
      label={t("settings-appearance-accent")}
      action={() => read("luft.accent") === "custom" && <EditColor onClick={pick} />}
      value={() => read("luft.accent")}
      options={(["wallpaper", "white", "custom"] as const).map(
        (id) => [id, t(`settings-appearance-accent-${id}`)] as const,
      )}
      onChange={(accent) => (accent === "custom" && !chosen() ? pick() : change({ "luft.accent": accent }))}
      picture={(accent) => {
        if (accent === "custom") return () => <OwnSwatch color={chosen()} />;
        return (
          <Swatch color={accent === "white" ? "#ffffff" : undefined}>
            {accent === "wallpaper" && <Backdrop round />}
          </Swatch>
        );
      }}
    />
  );
}

/** A corner of a window, close up. */
function Corner({ rounded }: { rounded: boolean }) {
  return (
    <view class="h-9 w-[58px] overflow-hidden">
      <view
        class="absolute bg-popup"
        style={{
          x: 5,
          y: 5,
          width: 90,
          height: 70,
          radius: rounded ? 15 : 0,
          round: true,
          borderWidth: 2.5,
          borderColor: colors.text,
        }}
      />
    </view>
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
            label={t(`settings-appearance-style-${id}`)}
            selected={() => mode() === id}
            onClick={() => choose(id)}
          >
            <Style mode={id} />
          </OptionTile>
        ))}
      </Tiles>
      {() => (
        <Tiles fill>
          <Accent />
          <PictureTile
            label={t("settings-appearance-corners")}
            value={() => read("luft.rounded-window-corners")}
            options={[
              [true, t("settings-appearance-corners-rounded")],
              [false, t("settings-appearance-corners-square")],
            ]}
            onChange={(rounded) => change({ "luft.rounded-window-corners": rounded })}
            picture={(rounded) => <Corner rounded={rounded} />}
          />
          {mode() === "auto" &&
            optionsTile("luft.dark-schedule", "settings-appearance-schedule", "cloud-sun", [
              ["sunset", "settings-appearance-schedule-sunset"],
              ["custom", "settings-appearance-schedule-custom"],
            ])}
          {read("luft.dark-schedule") === "custom" &&
            timeTile("luft.dark-schedule-from", "settings-appearance-dark-from")}
          {read("luft.dark-schedule") === "custom" &&
            timeTile("luft.dark-schedule-to", "settings-appearance-light-from")}
          {mode() !== "light" && toggleTile("luft.pure-black", "settings-appearance-pure-black", "circle")}
        </Tiles>
      )}
    </Sections>
  );
}
