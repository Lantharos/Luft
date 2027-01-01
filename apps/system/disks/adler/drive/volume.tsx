import { Button, bytes, colors, Icon, MenuButton, percent, Ring, t } from "@luft/kontur";
import { Blocks } from "../drawings/blocks.tsx";
import { Padlock } from "../drawings/padlock.tsx";
import { filesystemName, folderName, freeOn, inner, isLocked, isProtected, usedShare, volumeName } from "../format.ts";
import { edit, showSpace } from "../state/drives.ts";
import { explorable } from "../state/partitionTypes.ts";
import type { Drive, Volume } from "../state/types.ts";
import { volumeMenu } from "./menus.ts";
import { Facet } from "./facet.tsx";
import { Stage } from "./stage.tsx";

const later = () => {};

function Name({ volume, detail }: { volume: Volume; detail: string }) {
  return (
    <view class="min-w-0 flex-col gap-0.5">
      <view class="text-title font-semibold">{volumeName(volume)}</view>
      <view class="text-body text-muted truncate">{detail}</view>
    </view>
  );
}

function Locked({ volume }: { volume: Volume }) {
  return (
    <view class="items-center gap-5">
      <Padlock />
      <view class="min-w-0 flex-col items-start gap-3.5">
        <Name volume={volume} detail={`${filesystemName(volume)} · ${bytes(volume.size)}`} />
        <Button primary label={t("disks-action-unlock")} onClick={later} />
      </view>
    </view>
  );
}

function Opened({ drive, volume }: { drive: Drive; volume: Volume }) {
  const contents = inner(volume);
  const share = usedShare(volume);
  const free = freeOn(volume);
  const mounted = contents.mountPoints.length > 0;
  const fixed = isProtected(volume) || drive.readOnly;
  const detail = [free !== null && t("disks-free", { size: bytes(free) }), filesystemName(volume)].filter(Boolean);
  return (
    <view class="items-center gap-5">
      {share !== null && (
        <Ring label={t("disks-used", { size: percent(share) })} fraction={() => share} size={84}>
          <view class="text-label font-semibold tabular-nums">{percent(Math.floor(share * 100) / 100)}</view>
        </Ring>
      )}
      <view class="grow min-w-0 flex-col items-start gap-3.5">
        <Name volume={volume} detail={detail.join(" · ")} />
        {!fixed && (
          <view class="gap-2">
            {mounted ? (
              <>
                <Button primary label={t("disks-action-open")} onClick={later} />
                <Button label={t("disks-action-unmount")} onClick={later} />
              </>
            ) : (
              contents.usage === "filesystem" && <Button primary label={t("disks-action-mount")} onClick={later} />
            )}
          </view>
        )}
      </view>
    </view>
  );
}

export function VolumeStage({ drive, volume }: { drive: Drive; volume: Volume }) {
  const contents = inner(volume);
  const locked = isLocked(volume);
  const fixed = isProtected(volume) || drive.readOnly;
  const filesystem = contents.usage === "filesystem";
  const startup = contents.startup;
  const on = (lit: boolean) => (
    <Icon name={lit ? "circle-check" : "circle"} size={18} color={lit ? colors.accent : colors.muted} />
  );
  const looks = (explorable(volume) || volume.encryption?.cleartext) && (
    <Facet label={t("disks-space-using")} picture={<Blocks />} onClick={() => showSpace(volume)} />
  );
  const facets = [
    (filesystem || volume.encryption) && (
      <Facet
        label={t("disks-action-encryption")}
        icon="lock"
        trailing={on(!!volume.encryption)}
        onClick={later}
      />
    ),
    !fixed && filesystem && !drive.removable && (
      <Facet
        label={t("disks-details-startup")}
        value={startup ? folderName(startup.directory) : undefined}
        icon="power"
        trailing={on(!!startup)}
        onClick={later}
      />
    ),
    !fixed && !locked && drive.table && (
      <Facet label={t("disks-resize")} icon="move-horizontal" onClick={() => edit(true)} />
    ),
  ].filter(Boolean);
  return (
    <Stage
      share={looks || !facets.length ? undefined : "27%"}
      facets={
        (looks || facets.length > 0) && (
          <view class="grow gap-1.5">
            {looks && <view class="w-0 flex-col" style={{ grow: 1.1 }}>{looks}</view>}
            {facets.length > 0 && <view class="grow w-0 flex-col gap-1.5">{facets}</view>}
          </view>
        )
      }
    >
      {locked ? <Locked volume={volume} /> : <Opened drive={drive} volume={volume} />}
      <view class="absolute" style={{ inset: [6, 2, null, null] }}>
        <MenuButton
          icon="ellipsis"
          label={t("disks-more", { name: volumeName(volume) })}
          groups={() => volumeMenu(drive, volume)}
        />
      </view>
    </Stage>
  );
}
