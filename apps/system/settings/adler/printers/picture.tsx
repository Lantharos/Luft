import type { Child } from "@lantharos/adler";
import { colors, materials } from "@lantharos/kontur";

const { dark, paper, shadow, shell } = materials;

const lines = [40, 48, 32];

/** A printer with a page on its way out. */
export function PrinterPicture() {
  return (
    <view class="w-[156px] h-[112px] shrink-0">
      <view
        class="absolute"
        style={{ background: paper, inset: [4, 42, null, 42], height: 40, radius: 3, boxShadow: shadow }}
      />
      <view class="absolute rounded-row" style={{ ...shell, inset: [28, 12, null, 12], height: 54 }}>
        <view class="absolute size-2 rounded-full bg-accent" style={{ round: true, inset: [10, 12, null, null] }} />
        <view class="absolute h-1.5 rounded-full" style={{ inset: [null, 20, 11, 20], background: dark }} />
      </view>
      <view
        class="absolute flex-col gap-1.5 px-2.5 pt-3"
        style={{ background: paper, inset: [68, 38, 2, 38], radius: 3, boxShadow: shadow }}
      >
        {lines.map((width) => (
          <view class="h-[3px] rounded-full" style={{ width, background: "#00000030" }} />
        ))}
      </view>
    </view>
  );
}

/** A printer with what there is to say about it on the page it prints. */
export function PrintedPage({ problem, children }: { problem: boolean; children: Child }) {
  return (
    <view class="w-full flex-col items-center">
      <view style={{ background: paper, width: 230, height: 24, radius: 3, boxShadow: shadow }} />
      <view class="w-full h-[60px]" style={{ maxWidth: 460 }}>
        <view class="absolute left-0 right-0 top-0 rounded-row" style={{ ...shell, height: 76 }}>
          <view
            class="absolute size-2.5 rounded-full"
            style={{ round: true, inset: [14, 16, null, null], background: problem ? colors.danger : colors.accent }}
          />
          <view class="absolute h-2 rounded-full" style={{ inset: [null, 32, 12, 32], background: dark }} />
        </view>
      </view>
      <view
        class="w-full flex-col items-center gap-4 px-6 pt-5 pb-6"
        style={{ background: paper, maxWidth: 372, radius: 4, boxShadow: shadow }}
      >
        {children}
      </view>
    </view>
  );
}
