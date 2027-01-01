import type { Child } from "@lantharos/adler";
import { Button, bytes, MenuButton, t } from "@luft/kontur";
import { openFormat } from "../dialogs/format.tsx";
import { freeOn, inner, isLocked, isProtected, volumeName } from "../format.ts";
import { create } from "../editor/edits.ts";
import { drive, edit, showSpace, systems } from "../state/drives.ts";
import { explorable } from "../state/partitionTypes.ts";
import type { Volume } from "../state/types.ts";
import { volumeMenu } from "./menus.ts";
import { current } from "./pieces.ts";

const later = () => {};

export function Bar({ text, children }: { text?: string; children?: Child }) {
  return (
    <view class="grow items-center gap-5 pl-3.5 pr-2.5 pt-2 pb-2.5" style={{ minHeight: 54 }}>
      {text && <view class="grow shrink-0 text-body">{text}</view>}
      <view class="shrink-0 items-center gap-2">{children}</view>
    </view>
  );
}

function OfVolume({ volume, named }: { volume: Volume; named: boolean }) {
  const shown = drive()!;
  const contents = inner(volume);
  const fixed = isProtected(volume) || shown.readOnly;
  const mounted = contents.mountPoints.length > 0;
  const system = systems().find(({ parts }) => parts.some(({ block }) => block === volume.block));
  const free = freeOn(volume);
  const room = free !== null && t("disks-free", { size: bytes(free) });
  const primary = isLocked(volume)
    ? "unlock"
    : fixed || contents.usage !== "filesystem"
      ? null
      : mounted
        ? "open"
        : "mount";
  return (
    <Bar text={named ? room || undefined : [volumeName(volume), bytes(volume.size)].join(" · ")}>
      {primary && named && <Button primary label={t(`disks-action-${primary}`)} onClick={later} />}
      {(explorable(volume) || (volume.encryption?.cleartext && mounted)) && (
        <Button label={t("disks-space-using")} onClick={() => showSpace(volume)} />
      )}
      {system && <Button label={t("disks-remove-system", { name: system.name })} onClick={later} />}
      <MenuButton
        icon="ellipsis"
        label={t("disks-more", { name: volumeName(volume) })}
        groups={() => volumeMenu(shown, volume)}
      />
    </Bar>
  );
}

function OfFree({ named }: { named: boolean }) {
  const shown = drive()!;
  const gap = current()!;
  const start = () => {
    edit(true);
    create(gap, shown.removable ? "exfat" : "ext4");
  };
  return (
    <Bar text={named ? undefined : t("disks-free", { size: bytes(gap.size) })}>
      {shown.table ? (
        <Button primary label={t("disks-new-partition")} onClick={start} />
      ) : (
        <Button primary label={t("disks-action-format-drive")} onClick={() => openFormat(shown)} />
      )}
      {shown.luft.some(({ offset }) => offset === gap.offset) && (
        <Button label={t("disks-free-give-luft")} onClick={later} />
      )}
    </Bar>
  );
}

/** What can be done about the piece that’s picked. */
export function Look({ named }: { named: boolean }) {
  const key = current()!.key;
  const volume = drive()!.segments.find((each) => each.kind === "volume" && each.block === key);
  return volume?.kind === "volume" ? <OfVolume volume={volume} named={named} /> : <OfFree named={named} />;
}
