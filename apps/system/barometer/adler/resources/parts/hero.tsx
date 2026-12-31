import type { Child, Color } from "@lantharos/adler";
import { History, type HistoryProps } from "./history.tsx";

interface Figure {
  value: Child;
  label: Child;
  /** The color of its line, where there are several. */
  color?: Color;
}

interface HeroProps extends HistoryProps {
  figures: Figure[];
  /** What this is, such as a processor’s name. */
  name?: Child;
}

/** The reading a page is about, large. */
export function Hero({ figures, name, ...history }: HeroProps) {
  return (
    <view class="flex-col rounded-group bg-raised overflow-hidden" style={{ height: 268 }}>
      <view class="shrink-0 gap-8 px-5 pt-4 pb-3">
        {figures.map(({ value, label, color }) => (
          <view class="shrink-0 flex-col">
            <view class="text-page font-semibold tabular-nums">{value}</view>
            <view class="items-center gap-1.5">
              {color && <view class="size-2 rounded-full" style={{ background: color }} />}
              <view class="text-caption text-muted">{label}</view>
            </view>
          </view>
        ))}
        <view class="grow min-w-0 justify-end pt-2">
          <view class="min-w-0 text-caption text-muted truncate">{name}</view>
        </view>
      </view>
      <History guides={4} {...history} />
    </view>
  );
}
