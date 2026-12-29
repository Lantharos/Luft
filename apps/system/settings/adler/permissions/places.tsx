import { createSignal } from "@lantharos/adler";
import { Button, colors, Icon, IconButton, Switch, bytes, t } from "@luft/porcelain";
import type { AppAccess, PluggedDrive } from "../../src/lib/bindings";
import { row } from "../controls";
import { scroll } from "../connections/common";
import { permissionRow } from "./row";

type Change = (op: string, data: object) => void;

const driveName = (drive: PluggedDrive) => drive.label || t("settings-apps-drive-unnamed", { size: bytes(drive.size) });

export function Places({
  app,
  change,
  preview,
  pending,
}: {
  app: AppAccess;
  change: Change;
  preview: boolean;
  pending: () => string;
}) {
  const busy = () => !!pending();
  const remove = (label: string, onClick: () => void) =>
    !preview && <IconButton icon="x" label={label} onClick={onClick} disabled={busy} />;
  const share = (label: string, op: string, data: object = {}) =>
    !preview && <Button label={t(label)} busy={() => pending() === op} disabled={busy} onClick={() => change(op, data)} />;
  const folderRow = (folder: string, readOnly: boolean) =>
    permissionRow(
      folder,
      remove(t("settings-apps-folder-remove-app", { folder }), () => change("removeFolder", { folder })),
      readOnly ? t("settings-apps-folder-read-only") : undefined,
    );
  return (
    <>
      {permissionRow(
        t("settings-apps-folders"),
        share("settings-apps-folder-add", "addFolder", { title: t("settings-apps-folder-title") }),
        t("settings-apps-folders-hint"),
      )}
      {app.folders.map((path) => folderRow(path, false))}
      {app.readOnlyFolders.map((path) => folderRow(path, true))}
      {permissionRow(t("settings-apps-drives"), share("settings-apps-drive-give", "drives"), t("settings-apps-drives-hint"))}
      {app.drives.map((drive) => {
        const title = driveName(drive);
        const detail = [
          drive.readOnly && t("settings-apps-folder-read-only"),
          !drive.pluggedIn && t("settings-apps-drive-unplugged"),
        ]
          .filter(Boolean)
          .join(" · ");
        return permissionRow(
          title,
          remove(t("settings-apps-drive-remove-app", { drive: title }), () =>
            change("takeDrive", { drive: drive.drive, uuid: drive.uuid }),
          ),
          detail,
        );
      })}
    </>
  );
}

export function DrivePicker({ drives, change, disabled }: { drives: PluggedDrive[]; change: Change; disabled: () => boolean }) {
  const [readOnly, setReadOnly] = createSignal(false);
  const label = t("settings-apps-drive-read-only");
  if (!drives.length) return <view class="text-sm text-muted py-4">{t("settings-apps-drive-none")}</view>;
  return (
    <>
      {row(label, <Switch label={label} checked={readOnly} onChange={setReadOnly} />)}
      {scroll(
        drives.map((drive) => {
          const name = driveName(drive);
          return (
            <view
              class="items-center h-12 gap-3 rounded-xl px-3 hover:bg-hover"
              onClick={() => change("giveDrive", { drive: drive.drive, uuid: drive.uuid, readOnly: readOnly() })}
              accessibility={() => ({ role: "button", label: name, disabled: disabled() })}
            >
              <Icon name="hard-drive" size={20} color={colors.muted} />
              <view class="grow min-w-0 truncate">{name}</view>
              {drive.label && <view class="text-sm text-muted">{bytes(drive.size)}</view>}
            </view>
          );
        }),
        Math.min(280, 60 * drives.length),
      )}
    </>
  );
}
