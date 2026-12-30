import { colors, Group, OptionTile, percent, SelectRow, t, Tiles } from "@luft/kontur";
import { chooseColor, ColorRow } from "../shared/color";
import { change, options, read, slide } from "../shared/controls";
import { faces, type Face } from "./options";

const FIRST_COLOR = "#f8f5eb";
const COLOR = "luft.lock-screen-clock-color";

function ClockColor() {
  const color = () => read<string>(COLOR);
  const pick = () =>
    chooseColor(t("settings-lock-color"), color() || FIRST_COLOR, (color) => change({ [COLOR]: color }));
  return (
    <>
      <SelectRow
        label={t("settings-lock-color")}
        current={() => !!color()}
        options={[
          [false, t("settings-lock-auto")],
          [true, t("settings-appearance-accent-custom")],
        ]}
        choose={(custom) => (custom ? pick() : change({ [COLOR]: "" }))}
      />
      {() => color() && <ColorRow color={color} onClick={pick} />}
    </>
  );
}

export function Clock() {
  return (
    <>
      <Tiles columns={3} narrowest={130}>
        {(Object.keys(faces) as Face[]).map((id) => {
          const { family, height, weight, tracking } = faces[id];
          const selected = () => read("luft.lock-screen-clock") === id;
          return (
            <OptionTile
              label={t("settings-lock-" + id)}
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
      <Group>
        {slide("luft.lock-screen-clock-size", "settings-lock-size", { min: 0.3, max: 1, step: 0.05, format: percent })}
        <ClockColor />
        {options("luft.lock-screen-date", "settings-lock-date", [
          ["above", "settings-lock-above"],
          ["below", "settings-lock-below"],
        ])}
      </Group>
    </>
  );
}
