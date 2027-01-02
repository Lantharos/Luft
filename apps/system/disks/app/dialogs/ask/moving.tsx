import { createMemo, type Accessor, type Child } from "@lantharos/adler";
import { bytes, Meter, t } from "@lantharos/kontur";
import type { MoveProgress } from "../../commands.ts";

interface MovingProps {
  label: string;
  progress: Accessor<MoveProgress | null>;
  /** What’s said until something moves. */
  children: Child;
}

/** How much of a partition has been copied to its new place. */
export function Moving({ label, progress, children }: MovingProps) {
  const moving = createMemo(() => !!progress());
  const now = () => progress() ?? { copied: 0, total: 1 };
  return () => {
    if (!moving()) return <view class="text-body text-muted">{children}</view>;
    return (
      <view class="flex-col gap-2.5">
        <view class="h-1.5">
          <Meter label={label} fraction={() => now().copied / now().total} />
        </view>
        <view class="text-body text-muted tabular-nums">
          {() => t("disks-give-copied", { copied: bytes(now().copied), total: bytes(now().total) })}
        </view>
      </view>
    );
  };
}
