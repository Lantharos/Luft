import { colors, Icon, percentPoints, t } from "@luft/kontur";
import type { Printer } from "../shared/types";

const SOME_LEFT = -3;
const LOW = 10;

export const ink = (color: string) => color.match(/#[\da-f]{6}/i)?.[0];

/** How much ink or toner is left, in its own color. */
export function Supplies({ markers }: Pick<Printer, "markers">) {
  return (
    <view
      class="flex-wrap gap-5 p-4 rounded-group bg-raised"
      accessibility={{ role: "group", label: t("settings-printers-supplies") }}
    >
      {markers.map(([name, level, color]) => {
        const some = level === SOME_LEFT;
        return (
          <view class="items-center gap-2.5">
            <view class="w-2 h-8 shrink-0 rounded-full overflow-hidden flex-col justify-end bg-selected">
              {(some || level >= 0) && (
                <view
                  class="w-full rounded-full"
                  style={{
                    background: ink(color) ?? colors.muted,
                    height: some ? "100%" : `${Math.min(level, 100)}%`,
                    opacity: some ? 0.45 : 1,
                  }}
                />
              )}
            </view>
            <view class="flex-col">
              <view class="text-caption text-muted">{name}</view>
              <view class="items-center gap-1 text-body font-medium">
                {level >= 0
                  ? percentPoints(level)
                  : t(some ? "settings-printers-supply-some" : "settings-printers-supply-unknown")}
                {level >= 0 && level < LOW && <Icon name="triangle-alert" size={13} color={colors.danger} />}
              </view>
            </view>
          </view>
        );
      })}
    </view>
  );
}
