import type { Child } from "@lantharos/adler";
import { colors, materials } from "@lantharos/kontur";

export const WALLPAPER = "/usr/share/backgrounds/luft/Luft/Night.jpg";

/** A laptop, open, with something on its screen. */
export function Laptop({ children }: { children?: Child }) {
  return (
    <view class="flex-col items-center shrink-0">
      <view
        class="p-1.5"
        style={{ width: 190, height: 124, radius: 12, background: materials.edge, boxShadow: materials.shadow }}
      >
        <view class="grow items-center justify-center overflow-hidden" style={{ radius: 7, background: materials.hole }}>
          <image class="absolute inset-0 size-full" src={WALLPAPER} fit="cover" />
          {children}
        </view>
      </view>
      <view class="justify-center" style={{ ...materials.shell, width: 226, height: 11, radius: 5 }}>
        <view style={{ width: 40, height: 4, radius: 2, background: materials.metal }} />
      </view>
    </view>
  );
}

const ribbon = colors.accent;

/** The same laptop as a present. */
export function Present() {
  const loop = (rotate: number, x: number) => (
    <view
      class="absolute"
      style={{ inset: [-16, null, null, 95 - 17 + x], width: 34, height: 20, radius: 10, rotate, borderWidth: 5, borderColor: ribbon }}
    />
  );
  return (
    <view class="shrink-0">
      <Laptop />
      <view class="absolute" style={{ inset: [0, null, 11, 106], width: 14, background: ribbon }} />
      <view class="absolute" style={{ inset: [56, 18, null, 18], height: 14, background: ribbon }} />
      <view class="absolute" style={{ inset: [0, null, null, 18], width: 190 }}>
        {loop(24, -17)}
        {loop(-24, 17)}
        <view class="absolute rounded-full" style={{ round: true, inset: [-9, null, null, 88], width: 14, height: 14, background: ribbon }} />
      </view>
    </view>
  );
}
