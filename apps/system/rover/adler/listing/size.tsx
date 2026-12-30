import { Slider, t } from "@luft/kontur";
import { sizes, type gridSize } from "../navigation/preferences.ts";

/** How large the icons in a grid are. */
export function IconSize({ sizing }: { sizing: Pick<ReturnType<typeof gridSize>, "grid" | "setGrid"> }) {
  return (
    <view class="w-24 shrink-0">
      <Slider
        label={t("rover-more-icon-size")}
        current={() => sizes.indexOf(sizing.grid())}
        apply={(step) => sizing.setGrid(sizes[step]!)}
        max={sizes.length - 1}
        step={1}
        format={(step) => `${sizes[step]}`}
      />
    </view>
  );
}
