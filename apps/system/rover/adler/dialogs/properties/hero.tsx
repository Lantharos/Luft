import type { Accessor, Child } from "@lantharos/adler";
import { Spinner } from "@lantharos/kontur";

interface HeroProps {
  art: Child;
  /** What matters most about it, such as its size. */
  figure: Child;
  /** Whether that’s still being added up. */
  busy?: Accessor<boolean>;
  details: Child[];
}

/** What a dialog about files is about: its picture, and how much there is. */
export function Hero({ art, figure, busy, details }: HeroProps) {
  return (
    <view class="items-center gap-6">
      <view class="shrink-0 items-center justify-center" style={{ width: 172, height: 124 }}>
        {art}
      </view>
      <view class="grow min-w-0 flex-col gap-1">
        <view class="items-center gap-3">
          <view class="min-w-0 text-page font-semibold tabular-nums truncate">{figure}</view>
          {() => busy?.() && <Spinner />}
        </view>
        {details.filter(Boolean).map((detail) => (
          <view class="text-body text-muted truncate">{detail}</view>
        ))}
      </view>
    </view>
  );
}
