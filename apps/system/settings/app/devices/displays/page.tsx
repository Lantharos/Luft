import { createMemo } from "@lantharos/adler";
import { outputs } from "@lantharos/adler/shell";
import { percent, Sections, SliderTile, Spread, t, Tiles } from "@lantharos/kontur";
import { displays } from "../../commands";
import { optionsTile, toggleTile } from "../../shared/controls";
import { Screen, Shade } from "../../shared/screen";
import { change, read } from "../../shared/settings";
import { timeTile } from "../../system/language/time";
import { Arrangement } from "./arrangement";
import { Brightness } from "./brightness";
import { Face, StageFrame } from "./stage";

const COOLEST = 4700;
const RANGE = 3000;

function Connected() {
  return (
    <StageFrame>
      <view class="gap-3 px-6">
        {() =>
          outputs().map((display, index) => (
            <view class="h-44 rounded-row overflow-hidden" style={{ width: (176 * display.width) / display.height }}>
              <Face
                name={display.description || display.name || t("settings-display-number", { number: index + 1 })}
                main={index === 0}
              />
            </view>
          ))
        }
      </view>
    </StageFrame>
  );
}

const warmth = () => (COOLEST - read("night.temperature")) / RANGE;

/** The wallpaper in the evening, with a lamp’s light over it. */
function Evening() {
  const on = () => read("night.enabled") === true;
  return (
    <Screen width={196}>
      <Shade color="#ff8a1f" amount={() => (on() ? 0.12 + warmth() * 0.4 : 0)} />
    </Screen>
  );
}

function NightLight() {
  const custom = createMemo(() => !read("night.schedule-automatic"));
  return () => (
    <Spread share={0.5}>
      {toggleTile("night.enabled", "settings-display-night-light", "cloud-sun", {
        detail: t("settings-display-night-light-description"),
        picture: <Evening />,
      })}
      <SliderTile
        label={t("settings-display-night-light-warmth")}
        value={warmth}
        onChange={(amount) => change({ "night.temperature": Math.round(COOLEST - RANGE * amount) })}
        format={percent}
        disabled={() => !read("night.enabled")}
      />
      {optionsTile("night.schedule-automatic", "settings-display-night-light-schedule", "clock", [
        [true, "settings-display-night-light-automatic"],
        [false, "settings-display-night-light-custom"],
      ])}
      {custom() && (
        <Tiles narrowest={130}>
          {timeTile("night.schedule-from", "settings-display-night-light-from")}
          {timeTile("night.schedule-to", "settings-display-night-light-to")}
        </Tiles>
      )}
    </Spread>
  );
}

export function Displays() {
  return (
    <Sections>
      {() => {
        const state = displays();
        if (!state?.displays.some(({ enabled }) => enabled) || !state.displays.every(({ modes }) => modes.length))
          return <Connected />;
        return (
          <>
            <Arrangement state={state} />
            <Brightness displays={state.displays} />
          </>
        );
      }}
      <NightLight />
    </Sections>
  );
}
