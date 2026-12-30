import { colors } from "@luft/kontur";
import { dark, paper, shadow, shell } from "../shared/materials";

const lines = [40, 48, 32];

interface PrinterPictureProps {
  printing: boolean;
  problem?: boolean;
  /** Printed in a corner of the page. */
  inks?: string[];
}

/** A printer with a page on its way out while it’s printing. */
export function PrinterPicture({ printing, problem, inks = [] }: PrinterPictureProps) {
  return (
    <view class="w-[156px] h-[112px] shrink-0">
      <view
        class="absolute"
        style={{ background: paper, inset: [4, 42, null, 42], height: 40, radius: 3, boxShadow: shadow }}
      />
      <view class="absolute rounded-row" style={{ ...shell, inset: [28, 12, null, 12], height: 54 }}>
        <view
          class="absolute size-2 rounded-full"
          style={{ round: true, inset: [10, 12, null, null], background: problem ? colors.danger : colors.accent }}
        />
        <view class="absolute h-1.5 rounded-full" style={{ inset: [null, 20, 11, 20], background: dark }} />
      </view>
      <view class="absolute overflow-hidden" style={{ inset: [68, 28, -10, 28] }}>
        <view
          class="flex-col gap-1.5 px-2.5 justify-end pb-2.5"
          style={{
            background: paper,
            height: 42,
            margin: [0, 10, 0, 10],
            y: printing ? 0 : -16,
            radius: 3,
            boxShadow: shadow,
            settle: "smooth",
          }}
        >
          {inks.length > 0 && (
            <view class="gap-1">
              {inks.map((background) => (
                <view class="size-2" style={{ background }} />
              ))}
            </view>
          )}
          {lines.slice(inks.length ? 1 : 0).map((width) => (
            <view class="h-[3px] rounded-full" style={{ width, background: "#00000030" }} />
          ))}
        </view>
      </view>
    </view>
  );
}
