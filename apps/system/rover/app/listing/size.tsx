import { Slider, t } from "@lantharos/kontur";
import { sizes, type Sizing } from "../navigation/preferences.ts";

/** How large the icons in a grid are. */
export function IconSize({ sizing }: { sizing: Pick<Sizing, "grid" | "setGrid"> }) {
  return (
    <view class="w-24 shrink-0">
      <Slider
        label={t("rover-more-icon-size")}
        value={() => sizes.indexOf(sizing.grid())}
        onChange={(step) => sizing.setGrid(sizes[step]!)}
        max={sizes.length - 1}
        step={1}
        format={(step) => `${sizes[step]}`}
      />
    </view>
  );
}
