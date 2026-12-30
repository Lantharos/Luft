import { feed, outputs } from "@lantharos/adler";
import { Group, Sections, SliderRow, t } from "@luft/kontur";
import { change, options, read, toggle } from "../shared/controls";
import { timeRow } from "../language/time";
import { Arrangement } from "./arrangement";
import { Brightness } from "./brightness";
import { parse, type DisplayState } from "./model";
import { StageFrame } from "./stage";

const COOLEST = 4700;
const RANGE = 3000;

function Connected() {
  return (
    <StageFrame>
      <view class="gap-3 px-6">
        {() =>
          outputs().map((display, index) => (
            <view
              class="h-44 items-center justify-center flex-col gap-1 bg-control rounded-row px-3"
              style={{ width: (176 * display.width) / display.height }}
            >
              <view class="text-caption font-medium truncate">
                {display.description || display.name || t("settings-display-number", { number: index + 1 })}
              </view>
              <view class="text-caption text-muted">{display.width + " × " + display.height}</view>
            </view>
          ))
        }
      </view>
    </StageFrame>
  );
}

function NightLight() {
  return (
    <Group>
      {toggle("night.enabled", "settings-display-night-light", { detail: t("settings-display-night-light-description") })}
      {() =>
        read("night.enabled") && (
          <>
            <SliderRow
              label={t("settings-display-night-light-warmth")}
              current={() => (COOLEST - read<number>("night.temperature")) / RANGE}
              apply={(amount) => change({ "night.temperature": Math.round(COOLEST - RANGE * amount) })}
            />
            {options("night.schedule-automatic", "settings-display-night-light-schedule", [
              [true, "settings-display-night-light-automatic"],
              [false, "settings-display-night-light-custom"],
            ])}
            {() =>
              !read("night.schedule-automatic") && [
                timeRow("night.schedule-from", "settings-display-night-light-from"),
                timeRow("night.schedule-to", "settings-display-night-light-to"),
              ]
            }
          </>
        )
      }
    </Group>
  );
}

export function Displays() {
  const state = feed<DisplayState | null>("settings.display");
  return (
    <Sections>
      {() => {
        const data = state();
        const ready = data && data[2].some((head) => head[2]) && data[2].every((head) => head[5].length);
        if (!ready) return <Connected />;
        return (
          <>
            <Arrangement state={data} />
            <Brightness displays={data[2].map(parse)} />
          </>
        );
      }}
      <NightLight />
    </Sections>
  );
}
