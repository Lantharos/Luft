import { colors, localized, t } from "@lantharos/kontur";
import type { Metadata } from "../../commands.ts";

const day = localized((formats) => new Intl.DateTimeFormat(formats, { dateStyle: "medium" }));
const clock = localized((formats) => new Intl.DateTimeFormat(formats, { timeStyle: "short" }));

type Times = Pick<Metadata, "created" | "modified" | "opened">;

/** What has happened to a file, in the order it happened. */
export function Moments({ times }: { times: Times }) {
  const moments = (["created", "modified", "opened"] as const)
    .filter((name) => times[name] !== null)
    .sort((a, b) => times[a]! - times[b]!);
  if (!moments.length) return;
  return (
    <view class="rounded-group bg-raised px-4 py-4">
      {moments.map((name, index) => {
        const at = new Date(times[name]! * 1000);
        return (
          <view class="grow w-0 flex-col gap-0.5">
            <view class="items-center h-2.5" style={{ margin: [0, 0, 8, 0] }}>
              <view class="size-2.5 shrink-0 rounded-full" style={{ round: true, background: colors.accent }} />
              {index < moments.length - 1 && <view class="grow h-0.5 bg-selected" />}
            </view>
            <view class="text-caption text-muted">{t(`rover-properties-${name}`)}</view>
            <view class="text-body font-medium tabular-nums truncate">{day().format(at)}</view>
            <view class="text-caption text-muted tabular-nums">{clock().format(at)}</view>
          </view>
        );
      })}
    </view>
  );
}
