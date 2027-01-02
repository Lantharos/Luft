import type { Accessor } from "@lantharos/adler";
import { bytes, Meter, t } from "@lantharos/kontur";
import type { MoveProgress } from "../../state/types.ts";

/** How much of a partition has been copied to its new place. */
export function Moving({ label, progress }: { label: string; progress: Accessor<MoveProgress> }) {
  return (
    <view class="flex-col gap-2.5">
      <view class="h-1.5">
        <Meter label={label} fraction={() => progress().copied / progress().total} />
      </view>
      <view class="text-body text-muted tabular-nums">
        {() => t("disks-give-copied", { copied: bytes(progress().copied), total: bytes(progress().total) })}
      </view>
    </view>
  );
}
