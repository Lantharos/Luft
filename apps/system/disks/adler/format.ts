import { bytes, formats, localized, percent, t } from "@lantharos/kontur";
import { isEfiSystem, isLuftStorage, partitionType, typeLabel } from "./state/partitionTypes.ts";
import type { Drive, Filesystem, Health, Job, Segment, Volume } from "./state/types.ts";

const filesystems: Record<string, string> = {
  ext4: "ext4",
  ext3: "ext3",
  ext2: "ext2",
  btrfs: "Btrfs",
  xfs: "XFS",
  exfat: "exFAT",
  ntfs: "NTFS",
  vfat: "FAT32",
  f2fs: "F2FS",
  LVM2_member: "LVM",
  iso9660: "ISO 9660",
  udf: "UDF",
  squashfs: "SquashFS",
};

export const FILESYSTEMS: Filesystem[] = ["ext4", "btrfs", "exfat", "ntfs", "vfat", "xfs", "f2fs", "swap"];

const labelLimits: Record<Filesystem, number> = { ext4: 16, btrfs: 255, exfat: 15, ntfs: 32, vfat: 11, xfs: 12, f2fs: 512, swap: 16 };
/** How long a name can be on a filesystem. */
export const labelLimit = (filesystem: string) => labelLimits[filesystem as Filesystem] ?? 255;
export const tooLong = (label: string, filesystem: string) => {
  const limit = labelLimit(filesystem);
  return label.length > limit && t("disks-name-limit", { limit });
};

const celsius = localized(
  (formats) => new Intl.NumberFormat(formats, { style: "unit", unit: "celsius", maximumFractionDigits: 0 }),
);
export const temperature = (degrees: number) => celsius().format(degrees);

export function filesystemLabel(filesystem: string) {
  if (filesystem === "swap") return t("disks-filesystem-swap");
  if (filesystem === "crypto_LUKS") return t("disks-filesystem-encrypted");
  return filesystems[filesystem] ?? filesystem;
}

export const inner = (volume: Volume) => volume.encryption?.cleartext ?? volume;
export const isLocked = (volume: Volume) => !!volume.encryption && !volume.encryption.cleartext;
export const isProtected = (volume: Volume) => volume.system || !!volume.encryption?.cleartext?.system;

export function filesystemName(volume: Volume) {
  if (isLocked(volume)) return t("disks-filesystem-encrypted");
  const { fsType, usage } = inner(volume);
  if (!fsType) return t(usage ? "disks-filesystem-unknown" : "disks-filesystem-none");
  return filesystemLabel(fsType);
}

export const folderName = (path: string) => path.replace(/^\/var\/(mnt|home|srv|opt)(?=\/|$)/, "/$1");

const MOUNTED_BY_ITSELF = "/run/media/";

export function volumeName(volume: Volume) {
  if (isLuftStorage(volume.partitionType)) return t("disks-partition-type-luft-state");
  const contents = inner(volume);
  const label = volume.label || contents.label;
  if (label === "luft") return "Luft";
  if (label) return label;
  if (volume.partitionName) return volume.partitionName;
  if (isEfiSystem(volume)) return t("disks-partition-type-efi");
  const folder = contents.mountPoints.find((path) => !path.startsWith(MOUNTED_BY_ITSELF));
  if (folder) return folderName(folder);
  const type = partitionType(volume.partitionType);
  if (type && type.role !== "data") return typeLabel(type);
  return volume.number
    ? t("disks-partition-numbered", { number: volume.number })
    : volume.device.replace("/dev/", "");
}

export const segmentKey = (segment: Segment) =>
  segment.kind === "volume" ? segment.block : `free:${segment.offset}`;
export const segmentName = (segment: Segment) =>
  segment.kind === "volume" ? volumeName(segment) : t("disks-free-space");

export function usedShare(volume: Volume) {
  const { used } = inner(volume);
  return used === null || !volume.size ? null : Math.min(1, used / volume.size);
}

export function freeOn(volume: Volume) {
  const { used } = inner(volume);
  return used === null ? null : Math.max(0, volume.size - used);
}

const jobs: Record<string, string> = {
  "format-mkfs": "formatting",
  "format-erase": "erasing",
  "partition-create": "creating",
  "partition-delete": "deleting",
  "partition-modify": "changing",
  "filesystem-resize": "resizing",
  "partition-resize": "resizing",
  "filesystem-mount": "mounting",
  "filesystem-unmount": "unmounting",
  "encrypted-unlock": "unlocking",
  "encrypted-lock": "locking",
  "filesystem-check": "checking",
  "filesystem-repair": "repairing",
  "ata-smart-selftest": "testing",
  "drive-eject": "ejecting",
  "drive-power-off": "powering-off",
};
export function jobText({ operation: id, progress }: Job) {
  const operation = jobs[id] ?? "other";
  return progress === null
    ? t("disks-job", { operation })
    : t("disks-job-progress", { operation, progress: percent(progress) });
}

/** How long a drive has run, in the one unit that says it best. */
export function running(hours: number) {
  const say = (value: number, unit: string, digits = 0) =>
    new Intl.NumberFormat(formats(), {
      style: "unit",
      unit,
      unitDisplay: "long",
      maximumFractionDigits: digits,
    }).format(value);
  if (hours < 48) return say(hours, "hour");
  const days = Math.round(hours / 24);
  if (days < 60) return say(days, "day");
  const months = Math.round(days / 30.4);
  return months < 24 ? say(months, "month") : say(days / 365, "year", 1);
}

export function healthSummary(health: Health) {
  if (health.state !== "good") return t("disks-health-summary", { state: health.state });
  const facts = [
    health.temperature !== null && temperature(health.temperature),
    health.powerOnHours !== null && t("disks-health-use", { duration: running(health.powerOnHours) }),
  ].filter((fact): fact is string => !!fact);
  return facts.join(" · ");
}

/** Whether a drive is a part of the computer, so that erasing it takes more than a click. */
export const builtIn = ({ removable, kind }: Drive) => !removable && !["usb", "card", "image"].includes(kind);
/** Which drive a sentence is about, as the strings tell them apart. */
export const place = (drive: Drive) => (drive.removable ? "removable" : "built-in");

export const driveSummary = (drive: Drive) =>
  t("disks-drive-summary", { kind: drive.kind, size: bytes(drive.size) });

const UNKNOWN_SHARE = 0.05;
/** What’s free on a drive, in its partitions and beside them, unless one that matters can’t be looked into. */
export function freeOnDrive({ segments, size }: Drive) {
  let free = 0;
  for (const part of segments) {
    const room = part.kind === "free" ? part.size : freeOn(part);
    if (room === null && part.size > size * UNKNOWN_SHARE) return null;
    free += room ?? 0;
  }
  return free;
}
