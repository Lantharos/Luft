import { bytes, t, type MenuItem } from "@luft/kontur";
import { confirm } from "../dialogs/ask/confirm.tsx";
import { openDriveDetails } from "../dialogs/details/drive.ts";
import { openVolumeDetails } from "../dialogs/details/volume.tsx";
import { openManage } from "../dialogs/encryption/manage.tsx";
import { advancing } from "../dialogs/encryption/progress.ts";
import { openTurnOn } from "../dialogs/encryption/turnOn.tsx";
import { openFormat } from "../dialogs/format/format.tsx";
import { openSaveImage } from "../dialogs/images/save.tsx";
import { restoreImage } from "../dialogs/images/write.tsx";
import { openRemove } from "../dialogs/systems/remove.tsx";
import { openRename } from "../dialogs/volume/rename.tsx";
import { copy, copyable } from "../editor/clipboard.ts";
import { inner, isLocked, isProtected, volumeName } from "../format.ts";
import { encryptionOf, holdsLuft, isEncrypted, protection, systems, volumesOf } from "../state/drives.ts";
import { isLuftStorage } from "../state/partitionTypes.ts";
import { ask, askToOpen } from "../state/request.ts";
import type { Drive, Volume } from "../state/types.ts";
import { imaging, run } from "../state/work.ts";

const item = (id: string, icon: string, run: () => void, more: Partial<MenuItem> = {}): MenuItem => ({
  label: t("disks-action-" + id),
  icon,
  run,
  ...more,
});

const imageItems = (drive: Drive, target: { block: string; name: string }) => [
  item("save-image", "save", () => openSaveImage(target), { disabled: imaging() }),
  item("restore-image", "file-box", () => restoreImage(drive, target), { disabled: imaging() }),
];

const erasePartition = (drive: Drive, volume: Volume) =>
  confirm({
    about: volume.block,
    title: t("disks-delete-title", { name: volumeName(volume) }),
    detail: t("disks-delete-description", { size: bytes(volume.size), drive: drive.name }),
    action: t("disks-delete-action"),
    work: () => ask("volumes", "delete", { block: volume.block }),
  });

function encryptionItems(drive: Drive, volume: Volume) {
  if (isEncrypted(volume)) return [item("encryption", "lock", () => openManage(drive, volume))];
  const possible = protection().available && (volume.usage === "filesystem" || !volume.usage);
  return possible ? [item("encrypt", "lock", () => openTurnOn(drive, volume))] : [];
}

export function volumeMenu(drive: Drive, volume: Volume): MenuItem[][] {
  const { block, mountPoints, usage } = inner(volume);
  const details = item("details", "info", () => openVolumeDetails(drive, volume));
  const fixed = isProtected(volume);
  const own = holdsLuft(volume) || isLuftStorage(volume.partitionType);
  const act = (about: "volumes" | "encryption", kind: string, block: string) => () =>
    run(volume.block, () => ask(about, kind, { block }));
  const show = () => run(volume.block, () => askToOpen("volumes", "open", { path: mountPoints[0] }));
  if (fixed || drive.readOnly)
    return [[...(mountPoints.length && !own ? [item("open", "folder-open", show)] : []), details]];
  const filesystem = usage === "filesystem";
  const steady = !advancing(encryptionOf(volume));
  const encrypted = isEncrypted(volume);
  return [
    [
      details,
      ...(filesystem ? [item("rename", "pencil", () => openRename(volume))] : []),
      ...encryptionItems(drive, volume),
    ],
    [
      ...(filesystem && mountPoints.length ? [item("unmount", "eject", act("volumes", "unmount", block))] : []),
      ...(steady && encrypted && !isLocked(volume) ? [item("lock", "lock", act("encryption", "lock", volume.block))] : []),
    ],
    ...(steady
      ? [
          [
            ...(copyable(volume)
              ? [item("copy", "copy", () => copy(drive, volume), { hint: `${t("disks-key-ctrl")}+C` })]
              : []),
            ...imageItems(drive, { block: volume.block, name: volumeName(volume) }),
          ],
          [
            ...(usage ? [item("format", "eraser", () => openFormat(drive, volume), { destructive: true })] : []),
            ...(volume.number === null
              ? []
              : [item("delete", "trash-2", () => erasePartition(drive, volume), { destructive: true })]),
          ],
        ]
      : []),
  ].filter((group) => group.length);
}

export function driveMenu(drive: Drive): MenuItem[][] {
  const leftovers = systems()
    .filter((system) => system.drive === drive.id && !system.parts.length)
    .map((system) => ({
      label: t("disks-remove-system", { name: system.name }),
      icon: "power",
      run: () => openRemove(system),
    }));
  const details = [item("drive-details", "info", () => openDriveDetails(drive)), ...leftovers];
  const encrypting = volumesOf(drive).some((volume) => advancing(encryptionOf(volume)));
  if (drive.system || drive.readOnly || encrypting) return [details];
  return [
    details,
    imageItems(drive, drive),
    [item("format-drive", "eraser", () => openFormat(drive), { destructive: true })],
  ];
}
