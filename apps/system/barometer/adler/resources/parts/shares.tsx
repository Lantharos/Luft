import type { Accessor, Child, Style } from "@lantharos/adler";
import { colors } from "@lantharos/kontur";

export interface Share {
  label: string;
  amount: Accessor<number>;
  text: Accessor<string>;
  /** How strongly it’s drawn, or left out for what is free. */
  strength?: number;
}

const paint = (strength?: number): Style =>
  strength ? { background: colors.accent, opacity: strength } : { background: colors.control };

/** What something is divided in, as a bar with the parts named under it. */
export function Shares({ label, shares, note }: { label: string; shares: Share[]; note?: Child }) {
  const total = () => shares.reduce((sum, { amount }) => sum + amount(), 0) || 1;
  return (
    <view class="grow flex-col justify-between gap-3 rounded-group bg-raised px-4 pt-3 pb-3.5">
      <view class="items-center gap-2">
        <view class="grow min-w-0 text-body font-medium truncate">{label}</view>
        <view class="text-caption text-muted">{note}</view>
      </view>
      <view class="h-7 rounded-small overflow-hidden gap-[2px]">
        {shares.map(({ amount, strength }) => (
          <view
            class="h-full"
            style={() => ({ width: `${(amount() / total()) * 100}%`, ...paint(strength), settle: "smooth" })}
          />
        ))}
      </view>
      <view class="flex-wrap gap-6">
        {shares.map(({ label, text, strength }) => (
          <view class="items-center gap-2.5">
            <view class="rounded-full" style={{ width: 4, height: 30, ...paint(strength) }} />
            <view class="flex-col">
              <view class="text-body font-medium tabular-nums">{text}</view>
              <view class="text-caption text-muted">{label}</view>
            </view>
          </view>
        ))}
      </view>
    </view>
  );
}
