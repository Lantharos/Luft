import { colors } from "@luft/kontur";

const tones = [colors.accent, colors.tertiary, colors.secondary];

/** A small map of folders, the largest first. */
export function Blocks() {
  const block = (tone: number, opacity: number, grow: number) => (
    <view class="rounded-small" style={{ grow, width: 0, background: tones[tone], opacity }} />
  );
  return (
    <view class="grow gap-1 p-2.5">
      <view class="flex-col gap-1" style={{ grow: 5, width: 0 }}>
        <view class="grow">{block(0, 0.6, 1)}</view>
      </view>
      <view class="flex-col gap-1" style={{ grow: 4, width: 0 }}>
        <view class="gap-1" style={{ grow: 3 }}>
          {block(1, 0.5, 3)}
          {block(2, 0.5, 2)}
        </view>
        <view class="gap-1" style={{ grow: 2 }}>
          {block(2, 0.3, 2)}
          {block(0, 0.3, 2)}
          {block(1, 0.25, 1)}
        </view>
      </view>
    </view>
  );
}
