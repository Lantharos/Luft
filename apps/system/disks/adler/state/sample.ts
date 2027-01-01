import type { Drive, OtherSystem, Part, Reclaim, SpaceItem, Volume } from "./types.ts";

const GB = 1e9;
const MB = 1e6;
let at = 0;
let count = 0;
const volume = (size: number, given: Partial<Volume>): { kind: "volume" } & Volume => {
  const offset = at;
  at += size;
  count++;
  return {
    kind: "volume", block: `b${count}`, device: `/dev/sample${count}`, number: count, offset, size, label: "", usage: "filesystem",
    fsType: "ext4", uuid: "", mountPoints: [], used: null, swapActive: false, system: false, partitionType: null,
    partitionName: "", partitionUuid: "", flags: [], logical: false, encryption: null, startup: null, job: null, ...given,
  };
};
const free = (size: number) => {
  const offset = at;
  at += size;
  return { kind: "free" as const, offset, size };
};
const drive = (given: Partial<Drive> & Pick<Drive, "id" | "name" | "kind" | "size">, parts: () => Drive["segments"]): Drive => {
  at = 0;
  return {
    block: given.id, device: `/dev/${given.id}`, model: given.name, serial: "", removable: false, canPowerOff: false, system: false,
    readOnly: false, table: "gpt", extended: null, luft: [], job: null,
    health: { state: "good", temperature: 38, powerOnHours: 18600, badSectors: 0, warnings: [], selftest: { status: "success", remaining: null } },
    segments: parts(), ...given,
  };
};
const LUFT = "b23cae22-dcd5-4f2d-80ad-61e815236589";
const EFI = "c12a7328-f81f-11d2-ba4b-00a0c93ec93b";
const RECOVERY = "de94bba4-06d1-4d40-a16a-bfd50179d6ac";
const inside = (used: number, given: Partial<Volume> = {}) => ({
  kind: "luks2",
  cleartext: volume(0, { used, fsType: "btrfs", mountPoints: ["/var"], system: true, ...given }),
});

export const drives: Drive[] = [
  drive({ id: "nvme0n1", name: "Samsung SSD 990 PRO", kind: "nvme", size: 1000 * GB, system: true,
    luft: [{ offset: 685 * GB, size: 315 * GB, reach: { kind: "after" } }] }, () => [
    volume(1 * GB, { partitionType: EFI, fsType: "vfat", system: true, used: 0.1 * GB, mountPoints: ["/boot/efi"] }),
    volume(64 * GB, { label: "luft", system: true, used: 21 * GB, fsType: "btrfs", mountPoints: ["/"] }),
    volume(620 * GB, { partitionType: LUFT, usage: "crypto", fsType: "crypto_LUKS", encryption: inside(402 * GB) }),
    free(315 * GB),
  ]),
  drive({ id: "nvme1n1", name: "WD_BLACK SN850X", kind: "nvme", size: 2000 * GB }, () => [
    volume(0.3 * GB, { partitionType: EFI, fsType: "vfat" }),
    volume(780 * GB, { label: "Windows", fsType: "ntfs", used: 512 * GB }),
    volume(0.9 * GB, { partitionType: RECOVERY, fsType: "ntfs" }),
    volume(900 * GB, { label: "Games", used: 655 * GB, mountPoints: ["/run/media/me/Games"], startup: { directory: "/mnt/games", options: "" } }),
    free(318.8 * GB),
  ]),
  drive({ id: "sda", name: "Seagate IronWolf", kind: "hdd", size: 4000 * GB,
    health: { state: "warning", temperature: 44, powerOnHours: 41200, badSectors: 12, warnings: [], selftest: { status: "", remaining: null } } }, () => [
    volume(2600 * GB, { label: "Archive", used: 2210 * GB, mountPoints: ["/run/media/me/Archive"] }),
    volume(1400 * GB, { label: "Backups", usage: "crypto", fsType: "crypto_LUKS", encryption: { kind: "luks2", cleartext: null } }),
  ]),
  drive({ id: "sdb", name: "SanDisk Ultra", kind: "usb", size: 64 * GB, removable: true, canPowerOff: true, health: null }, () => [
    volume(64 * GB, { label: "Trips", fsType: "exfat", used: 41 * GB, mountPoints: ["/run/media/me/Trips"] }),
  ]),
  drive({ id: "sdc", name: "Lexar 128 GB", kind: "card", size: 128 * GB, removable: true, health: null, table: null }, () => [
    free(128 * GB),
  ]),
];

export const systems: OtherSystem[] = [
  { id: "windows", kind: "windows", name: "Windows 11", drive: "nvme1n1", size: 781 * GB,
    parts: drives[1]!.segments.slice(0, 3).flatMap((each) =>
      each.kind === "volume" ? [{ block: each.block, device: each.device, size: each.size, role: "system" as const, label: "", filesystem: each.fsType }] : []), startups: [], bitlocker: false, files: null },
];

const dir = (name: string, size: number, items: number, inner: number[]): SpaceItem => ({ kind: "dir", name, size, items, done: true, inner });
export const folder: SpaceItem[] = [
  dir("Videos", 148 * GB, 312, [62, 41, 20, 12, 8]),
  dir("Games", 96 * GB, 18402, [51, 30, 15]),
  dir("Projects", 41 * GB, 214009, [18, 9, 6, 4, 2]),
  dir("Pictures", 33 * GB, 8120, [20, 9, 4]),
  dir("Music", 18 * GB, 2210, [9, 5, 4]),
  { kind: "file", name: "debian.qcow2", size: 14 * GB },
  dir("Documents", 9 * GB, 1802, [5, 2, 1]),
  { kind: "other", count: 48, size: 3.2 * GB },
];

export const parts: Part[] = [
  { kind: "files", size: 362 * GB, measured: true, path: ["home"], version: null },
  { kind: "apps", size: 31 * GB, measured: true, path: [], version: null },
  { kind: "luft", size: 11.2 * GB, measured: true, path: [], version: "1.2-nightly.64" },
  { kind: "olderLuft", size: 6.8 * GB, measured: true, path: [], version: null },
  { kind: "other", size: 9.4 * GB, measured: true, path: [], version: null },
];

export const reclaim: Reclaim = {
  trash: { size: 12.4 * GB, items: 210, measured: true },
  downloads: { size: 8.1 * GB, items: 34, measured: true },
  caches: { size: 3.6 * GB, items: 0, measured: true },
  largest: [
    { path: ["Videos", "Archive", "wedding-2025-master.mov"], size: 38.2 * GB },
    { path: ["Machines", "debian.qcow2"], size: 14 * GB },
    { path: ["Games", "Strays", "assets.pak"], size: 9.7 * GB },
    { path: ["Videos", "drone-2026-07.mp4"], size: 740 * MB },
  ],
};
