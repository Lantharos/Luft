import { bytes, t, type IconName, type MenuItem, type PlainMessageId } from "@lantharos/kontur";
import { confirm } from "../dialogs/ask/confirm.tsx";
import type { Part, PartKind, SpaceItem, SpaceView } from "../commands.ts";
import { go, path, show, trash } from "./state.ts";

export interface Tile {
  key: string;
  kind: "dir" | "file" | "other" | "part";
  /** What it’s called in the folder, or nothing for what has no place of its own. */
  name: string;
  label: string;
  detail: string;
  size: number;
  /** The sizes of the largest things in a folder. */
  inner: number[];
  tone: number;
  icon: IconName;
  /** Whether it’s done measuring and can go to the trash. */
  removable: boolean;
}

const partIcons: Record<PartKind, IconName> = {
  files: "house",
  apps: "app-window",
  luft: "layers",
  olderLuft: "archive-restore",
  update: "download",
  other: "cog",
};
const partNames: Record<PartKind, PlainMessageId> = {
  files: "disks-space-part-files",
  apps: "disks-space-part-apps",
  luft: "disks-space-part-luft",
  olderLuft: "disks-space-part-older-luft",
  update: "disks-space-part-update",
  other: "disks-space-part-other",
};

function versionName(version: string) {
  const [release, number] = version.split("-nightly.");
  return number
    ? t("disks-space-version-nightly", { version: release!, number })
    : t("disks-space-version", { version: release! });
}

export const partTiles = (parts: Part[]): Tile[] =>
  parts.map(({ kind, size, path, version, measured }, index) => ({
    key: kind,
    kind: path.length ? "dir" : "part",
    name: path.at(-1) ?? "",
    label: version ? versionName(version) : t(partNames[kind]),
    detail: measured || size ? bytes(size) : t("disks-space-measuring-part"),
    size,
    inner: [],
    tone: index % 3,
    icon: partIcons[kind],
    removable: false,
  }));

const rest = (key: string, label: string, size: number): Tile => ({
  key,
  kind: "other",
  name: "",
  label,
  detail: bytes(size),
  size,
  inner: [],
  tone: 0,
  icon: "files",
  removable: false,
});

export function folderTiles({ children, hiddenCount, hiddenSize }: SpaceView): Tile[] {
  let folders = 0;
  const tile = (item: SpaceItem): Tile => {
    const { kind, size } = item;
    if (kind === "other") return rest("other", t("disks-space-small-files", { count: item.count }), size);
    const folder = kind === "dir";
    return {
      key: `${kind}:${item.name}`,
      kind,
      name: item.name,
      label: item.name,
      detail: bytes(size),
      size,
      inner: folder ? item.inner : [],
      tone: folder ? folders++ % 3 : 0,
      icon: folder ? "folder" : "file",
      removable: !folder || item.done,
    };
  };
  const tiles = children.map(tile);
  if (hiddenCount > 0) tiles.push(rest("hidden", t("disks-space-smaller-items", { count: hiddenCount }), hiddenSize));
  return tiles;
}

export function askToTrash(item: string[], size: number, kind: "file" | "folder") {
  confirm({
    about: "space",
    title: t("disks-trash-title", { name: item.at(-1)! }),
    detail: t("disks-trash-description", { kind, size: bytes(size) }),
    action: t("disks-trash-action"),
    work: () => trash(item),
  });
}

export function openTile({ kind, name }: Tile) {
  if (kind === "dir") go([...path(), name]);
}

export function tileMenu({ name, size, kind, removable }: Tile): MenuItem[][] {
  if (!name) return [];
  const item = [...path(), name];
  const shown: MenuItem[] = [{ label: t("disks-space-show"), icon: "folder-open", onClick: () => show(item) }];
  if (!removable) return [shown];
  const run = () => askToTrash(item, size, kind === "dir" ? "folder" : "file");
  return [shown, [{ label: t("disks-space-trash"), icon: "trash-2", destructive: true, onClick: run }]];
}
