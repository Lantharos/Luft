import type { Child } from "@lantharos/adler";
import { History, type HistoryProps } from "./history.tsx";

interface ReadingProps extends HistoryProps {
  value: Child;
  detail?: Child;
}

/** A smaller reading, with how it went under it. */
export function Reading({ value, detail, ...history }: ReadingProps) {
  return (
    <view class="grow flex-col rounded-group bg-raised overflow-hidden" style={{ minHeight: 138 }}>
      <view class="shrink-0 flex-col gap-1 px-4 pt-3 pb-2">
        <view class="text-body font-medium truncate">{history.label}</view>
        <view class="items-end gap-2">
          <view class="shrink-0 text-title font-semibold tabular-nums">{value}</view>
          <view class="min-w-0 text-caption text-muted truncate pb-0.5">{detail}</view>
        </view>
      </view>
      <History {...history} />
    </view>
  );
}
