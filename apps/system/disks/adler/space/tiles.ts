import { bytes, t } from "@luft/kontur";
import type { Part, PartKind, SpaceItem } from "../state/types.ts";

export interface Tile {
  key: string;
  kind: "dir" | "file" | "other" | "part";
  label: string;
  detail: string;
  size: number;
  /** The sizes of the largest things in a folder. */
  inner: number[];
  tone: number;
  icon: string;
}

const partIcons: Record<PartKind, string> = {
  files: "house",
  apps: "app-window",
  luft: "layers",
  olderLuft: "archive-restore",
  update: "download",
  other: "cog",
};
const partNames: Record<PartKind, string> = {
  files: "disks-space-part-files",
  apps: "disks-space-part-apps",
  luft: "disks-space-part-luft",
  olderLuft: "disks-space-part-older-luft",
  update: "disks-space-part-update",
  other: "disks-space-part-other",
};

export const partTiles = (parts: Part[]): Tile[] =>
  parts.map(({ kind, size, path }, index) => ({
    key: kind,
    kind: path.length ? "dir" : "part",
    label: t(partNames[kind]),
    detail: bytes(size),
    size,
    inner: path.length ? [148, 96, 41, 33, 18, 14, 9, 3] : [],
    tone: index % 3,
    icon: partIcons[kind],
  }));

export function folderTiles(items: SpaceItem[]): Tile[] {
  let folders = 0;
  return items.map((item) => ({
    key: item.kind === "other" ? "other" : item.name,
    kind: item.kind,
    label: item.kind === "other" ? t("disks-space-small-files", { count: item.count }) : item.name,
    detail: bytes(item.size),
    size: item.size,
    inner: item.kind === "dir" ? item.inner : [],
    tone: item.kind === "dir" ? folders++ % 3 : 0,
    icon: item.kind === "dir" ? "folder" : item.kind === "file" ? "file" : "files",
  }));
}
