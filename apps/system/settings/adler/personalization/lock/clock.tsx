import { colors, OptionTile, percent, PictureTile, t, Tiles } from "@lantharos/kontur";
import type { ClockFace } from "../../commands";
import { chooseColor, EditColor, OwnSwatch, Swatch } from "../../shared/color";
import { pictures, slideTile } from "../../shared/controls";
import { change, read } from "../../shared/settings";
import { faces } from "./options";

const FIRST_COLOR = "#f8f5eb";
const COLOR = "luft.lock-screen-clock-color" as const;

function ClockColor() {
  const color = () => read(COLOR);
  const pick = () =>
    chooseColor(t("settings-lock-color"), color() || FIRST_COLOR, (color) => change({ [COLOR]: color }));
  return (
    <PictureTile
      label={t("settings-lock-color")}
      action={() => color() && <EditColor onClick={pick} />}
      value={() => !!color()}
      options={[
        [false, t("settings-lock-auto")],
        [true, t("settings-appearance-accent-custom")],
      ]}
      onChange={(custom) => (custom ? pick() : change({ [COLOR]: "" }))}
      picture={(custom) => () => (custom ? <OwnSwatch color={color()} /> : <Swatch color={FIRST_COLOR} />)}
    />
  );
}

/** The clock as a block, and the date as a line on one side of it. */
function DateSide({ above, selected }: { above: boolean; selected: () => boolean }) {
  const ink = () => (selected() ? colors.accent : colors.text);
  const line = <view class="w-6 h-1 rounded-full" style={() => ({ background: ink() })} />;
  return (
    <view class="flex-col items-center justify-center gap-1.5 h-9">
      {above && line}
      <view class="font-semibold tabular-nums" style={{ fontSize: 22, height: 20, align: "center" }}>
        10:24
      </view>
      {!above && line}
    </view>
  );
}

export function Clock() {
  return (
    <view class="flex-col gap-2">
      <Tiles columns={3} narrowest={130}>
        {(Object.keys(faces) as ClockFace[]).map((id) => {
          const { family, height, weight, tracking } = faces[id];
          const selected = () => read("luft.lock-screen-clock") === id;
          return (
            <OptionTile
              label={t(`settings-lock-${id}`)}
              selected={selected}
              onClick={() => change({ "luft.lock-screen-clock": id })}
            >
              <view class="h-12 items-center justify-center">
                <view
                  class="text-center tabular-nums"
                  style={() => ({
                    color: selected() ? colors.text : colors.muted,
                    fontFamily: family,
                    fontSize: height * 0.84,
                    fontWeight: weight,
                    tracking,
                  })}
                >
                  {id === "stacked" ? "10\n24" : "10:24"}
                </view>
              </view>
            </OptionTile>
          );
        })}
      </Tiles>
      {slideTile("luft.lock-screen-clock-size", "settings-lock-size", {
        min: 0.3,
        max: 1,
        step: 0.05,
        format: percent,
      })}
      <Tiles>
        <ClockColor />
        {pictures("luft.lock-screen-date", "settings-lock-date", ["above", "below"], (side, selected) => (
          <DateSide above={side === "above"} selected={selected} />
        ))}
      </Tiles>
    </view>
  );
}
