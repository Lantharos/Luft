import { bytes, t } from "@luft/kontur";
import { filesystemName, folderName, inner, isLocked, volumeName } from "../../format.ts";
import { holdsLuft, isEncrypted } from "../../state/drives.ts";
import { isLuftStorage, typeName } from "../../state/partitionTypes.ts";
import type { Drive, Volume } from "../../state/types.ts";
import { openFacts } from "./facts.tsx";

function formatOf(volume: Volume) {
  if (!isEncrypted(volume)) return filesystemName(volume);
  if (isLocked(volume)) return t("disks-details-locked");
  return t("disks-details-encrypted", { filesystem: filesystemName(volume) });
}

function held(volume: Volume) {
  if (holdsLuft(volume)) return t("disks-details-holds-system");
  return volume.system && isLuftStorage(volume.partitionType) && t("disks-details-holds-files");
}

export function openVolumeDetails(drive: Drive, volume: Volume) {
  const contents = inner(volume);
  const { mountPoints, startup, uuid } = contents;
  const holds = held(volume);
  const type = typeName(volume.partitionType);
  openFacts(volumeName(volume), [
    [t("disks-details-format"), formatOf(volume)],
    [t("disks-details-size"), t("disks-details-size-bytes", { size: bytes(volume.size), count: volume.size })],
    holds && [t("disks-details-holds"), holds],
    !!mountPoints.length && [t("disks-details-mounted-at"), mountPoints.map(folderName).join(", ")],
    startup && [t("disks-details-startup"), t("disks-details-startup-mounts", { folder: startup.directory })],
    [t("disks-details-device"), volume.device],
    volume.number !== null && [
      t("disks-details-partition"),
      t("disks-details-partition-number", { number: volume.number, device: drive.device }),
    ],
    type && [t("disks-details-partition-type"), type],
    volume.partitionName && [t("disks-details-partition-name"), volume.partitionName],
    volume.uuid && [t("disks-details-uuid"), volume.uuid],
    contents !== volume && uuid && [t("disks-details-contents-uuid"), uuid],
  ]);
}
