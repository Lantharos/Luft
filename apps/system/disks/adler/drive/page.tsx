import { Button, bytes, colors, Icon, NavTile, t, Tiles } from "@luft/kontur";
import { DrivePicture } from "../drawings/drive.tsx";
import { driveSummary, freeOnDrive, healthSummary } from "../format.ts";
import { openFormat } from "../dialogs/format.tsx";
import { openHealth } from "../dialogs/health.tsx";
import { drive, segment, systems } from "../state/drives.ts";
import type { Drive } from "../state/types.ts";
import { FreeStage } from "./free.tsx";
import { DriveMap } from "./map.tsx";
import { VolumeStage } from "./volume.tsx";

function Header({ drive }: { drive: Drive }) {
  return (
    <view class="items-center gap-6">
      <DrivePicture kind={drive.kind} />
      <view class="grow min-w-0 flex-col gap-0.5">
        <view class="text-page font-semibold truncate">{t("disks-free", { size: bytes(freeOnDrive(drive)) })}</view>
        <view class="text-body text-muted truncate">{driveSummary(drive)}</view>
      </view>
      {drive.health && (
        <view class="shrink-0 flex-col" style={{ width: 272 }}>
          <Health drive={drive} />
        </view>
      )}
    </view>
  );
}

function Health({ drive }: { drive: Drive }) {
  const health = drive.health!;
  const good = health.state === "good";
  const color = good ? colors.accent : health.state === "failing" ? colors.danger : colors.warning;
  return (
    <NavTile
      label={t("disks-health-title", { state: health.state })}
      value={healthSummary(health)}
      leading={<Icon name={good ? "circle-check" : "triangle-alert"} size={26} color={color} />}
      onClick={() => openHealth(drive)}
    />
  );
}

export function DrivePage() {
  return () => {
    const shown = drive();
    if (!shown) return;
    const others = systems().filter((system) => system.drive === shown.id);
    const format = () => openFormat(shown);
    return (
      <view class="flex-col gap-4">
        <Header drive={shown} />
        <view class="flex-col">
          <DriveMap />
          {() => {
            const part = segment();
            return part.kind === "volume" ? (
              <VolumeStage drive={shown} volume={part} />
            ) : (
              <FreeStage drive={shown} size={part.size} format={format} />
            );
          }}
        </view>
        <Tiles fill>
          {others.map((system) => (
            <NavTile
              icon={system.kind === "windows" ? "windows" : "monitor"}
              label={system.name}
              value={bytes(system.size)}
              trailing={<Button label={t("disks-systems-remove")} onClick={() => {}} />}
            />
          ))}
        </Tiles>
      </view>
    );
  };
}
