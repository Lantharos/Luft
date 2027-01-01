import { t, type MenuItem } from "@luft/kontur";
import { inner, isLocked, isProtected } from "../format.ts";
import type { Drive, Volume } from "../state/types.ts";

const item = (id: string, icon: string, run = () => {}, destructive?: boolean): MenuItem => ({
  label: t(`disks-action-${id}`),
  icon,
  run,
  destructive,
});

const imageItems = () => [item("save-image", "file-down"), item("restore-image", "file-up")];

export function volumeMenu(drive: Drive, volume: Volume): MenuItem[][] {
  const details = [item("details", "info")];
  if (isProtected(volume) || drive.readOnly) return [details];
  const contents = inner(volume);
  const filesystem = contents.usage === "filesystem";
  return [
    [
      ...details,
      ...(filesystem ? [item("rename", "pencil")] : []),
      ...(filesystem && !drive.removable ? [item("startup", "power")] : []),
      volume.encryption ? item("encryption", "lock") : item("encrypt", "lock"),
    ],
    [
      ...(contents.mountPoints.length ? [item("unmount", "eject")] : []),
      ...(volume.encryption && !isLocked(volume) ? [item("lock", "lock")] : []),
    ],
    imageItems(),
    [item("format", "eraser", undefined, true), ...(volume.number ? [item("delete", "trash-2", undefined, true)] : [])],
  ].filter((group) => group.length);
}

export function driveMenu(drive: Drive, format: () => void): MenuItem[][] {
  const details = [item("drive-details", "info")];
  if (drive.system || drive.readOnly) return [details];
  return [details, imageItems(), [item("format-drive", "eraser", format, true)]];
}
