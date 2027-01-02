import { createMemo } from "@lantharos/adler";
import { Button, bytes, Meter, t } from "@lantharos/kontur";
import { drive, volumesOf } from "../state/drives.ts";
import { ask } from "../state/request.ts";
import type { ImageProgress } from "../state/types.ts";
import { dismissImage, image, run } from "../state/work.ts";

function amount({ copied, total, rate, finished }: ImageProgress) {
  if (finished) return t("disks-image-copied", { size: bytes(copied) });
  const both = { copied: bytes(copied), total: bytes(total) };
  return rate ? t("disks-image-progress-rate", { ...both, rate: bytes(rate) }) : t("disks-image-progress-total", both);
}

/** How far a disk image is that’s saved from a drive or written to it. */
export function ImageCard() {
  const here = createMemo(() => {
    const shown = drive();
    const block = image()?.block;
    return !!shown && (shown.block === block || volumesOf(shown).some((volume) => volume.block === block));
  });
  const finished = createMemo(() => !!image()?.finished);
  const title = () =>
    t("disks-image-progress", {
      direction: image()?.restoring ? "writing" : "saving",
      finished: finished() ? "yes" : "no",
    });
  return () =>
    here() && (
      <view class="flex-col gap-3 rounded-group bg-raised pl-4 pr-3 py-3">
        <view class="items-center gap-3">
          <view class="grow min-w-0 flex-col gap-0.5">
            <view class="text-body font-medium truncate">{title}</view>
            <view class="text-caption text-muted tabular-nums">{() => image() && amount(image()!)}</view>
          </view>
          {() =>
            finished() ? (
              <Button label={t("disks-done")} onClick={dismissImage} />
            ) : (
              <Button label={t("disks-cancel")} onClick={() => run("image", () => ask("images", "cancel"))} />
            )
          }
        </view>
        {() =>
          !finished() && (
            <view class="h-1.5 mr-1">
              <Meter label={title()} fraction={() => (image()?.total ? image()!.copied / image()!.total : 0)} />
            </view>
          )
        }
      </view>
    );
}
