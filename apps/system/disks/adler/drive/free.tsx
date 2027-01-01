import { Button, bytes, colors, Icon, t } from "@luft/kontur";
import { edit } from "../state/drives.ts";
import type { Drive } from "../state/types.ts";
import { Facet } from "./facet.tsx";
import { Stage } from "./stage.tsx";

/** Free space turning into more of Luft. */
function Given() {
  return (
    <view class="grow items-center justify-center gap-3">
      <view class="size-11 rounded-row bg-accent items-center justify-center">
        <Icon name="house" size={22} color={colors.accentText} />
      </view>
      <Icon name="arrow-left" size={20} color={colors.muted} />
      <view class="h-11 w-24 rounded-row" style={{ borderWidth: 2, borderColor: colors.accent }} />
    </view>
  );
}

/** Room on a drive that belongs to nothing yet. */
export function FreeStage({ drive, size, format }: { drive: Drive; size: number; format: () => void }) {
  const title = (
    <view class="grow min-w-0 text-title font-semibold">
      {drive.table ? t("disks-free", { size: bytes(size) }) : t("disks-no-partitions")}
    </view>
  );
  const button = drive.table ? (
    <Button primary label={t("disks-new-partition")} onClick={() => edit(true)} />
  ) : (
    <Button primary label={t("disks-action-format-drive")} onClick={format} />
  );
  if (!drive.luft.length) return <view class="items-center gap-4 rounded-group bg-raised pl-5 pr-4 py-4">{title}{button}</view>;
  return (
    <Stage facets={<Facet label={t("disks-free-give-luft")} picture={<Given />} onClick={() => {}} />}>
      <view class="flex-col items-start gap-3.5">
        {title}
        {button}
      </view>
    </Stage>
  );
}
