import { colors, Icon, percentPoints, t } from "@lantharos/kontur";
import type { Printer } from "../../commands";

const SOME_LEFT = -3;
const LOW = 10;

const ink = (color: string) => color.match(/#[\da-f]{6}/i)?.[0];

/** How much ink or toner is left, in its own color, on paper. */
export function Supplies({ markers }: Pick<Printer, "markers">) {
  return (
    <view
      class="flex-wrap justify-center gap-5"
      accessibility={{ role: "group", label: t("settings-printers-supplies") }}
    >
      {markers.map(([name, level, color]) => {
        const some = level === SOME_LEFT;
        return (
          <view class="items-center gap-2.5">
            <view class="w-2 h-8 shrink-0 rounded-full overflow-hidden flex-col justify-end bg-[#00000018]">
              {(some || level >= 0) && (
                <view
                  class="w-full rounded-full"
                  style={{
                    background: ink(color) ?? colors.muted.light,
                    height: some ? "100%" : `${Math.min(level, 100)}%`,
                    opacity: some ? 0.45 : 1,
                  }}
                />
              )}
            </view>
            <view class="flex-col">
              <view class="text-caption text-[#1d1c1bb0]">{name}</view>
              <view class="items-center gap-1 text-body font-medium text-[#1d1c1b]">
                {level >= 0
                  ? percentPoints(level)
                  : t(some ? "settings-printers-supply-some" : "settings-printers-supply-unknown")}
                {level >= 0 && level < LOW && <Icon name="triangle-alert" size={13} color={colors.danger.light} />}
              </view>
            </view>
          </view>
        );
      })}
    </view>
  );
}
