import { createSignal } from "@lantharos/adler";
import { Button, bytes, Dialog, Group, IconButton, openDialog, Row, Section, SwitchRow, t } from "@luft/kontur";
import type { AppAccess, PluggedDrive } from "../shared/types";
import type { Change } from "./access";

const driveName = (drive: PluggedDrive) => drive.label || t("settings-apps-drive-unnamed", { size: bytes(drive.size) });

interface PlacesProps {
  app: AppAccess;
  change: Change;
  preview: boolean;
  /** What’s being changed right now, or nothing. */
  pending: () => string;
}

export function Places({ app, change, preview, pending }: PlacesProps) {
  const busy = () => !!pending();
  const remove = (label: string, op: string, data: object) =>
    !preview && <IconButton icon="x" label={label} disabled={busy} onClick={() => change(op, data)} />;
  const add = (id: string, op: string, data: object = {}) =>
    !preview && <Button label={t(id)} busy={() => pending() === op} disabled={busy} onClick={() => change(op, data)} />;
  const folder = (path: string, readOnly: boolean) => (
    <Row label={path} icon="folder" detail={readOnly && t("settings-apps-folder-read-only")}>
      {remove(t("settings-apps-folder-remove-app", { folder: path }), "removeFolder", { folder: path })}
    </Row>
  );
  return (
    <Section title={t("settings-apps-places")}>
      <Group>
        <Row label={t("settings-apps-folders")} detail={t("settings-apps-folders-hint")}>
          {add("settings-apps-folder-add", "addFolder", { title: t("settings-apps-folder-title") })}
        </Row>
        {app.folders.map((path) => folder(path, false))}
        {app.readOnlyFolders.map((path) => folder(path, true))}
        <Row label={t("settings-apps-drives")} detail={t("settings-apps-drives-hint")}>
          {add("settings-apps-drive-give", "drives")}
        </Row>
        {app.drives.map((drive) => {
          const name = driveName(drive);
          const detail = [
            drive.readOnly && t("settings-apps-folder-read-only"),
            !drive.pluggedIn && t("settings-apps-drive-unplugged"),
          ];
          return (
            <Row label={name} icon="hard-drive" detail={detail.filter(Boolean).join(" · ")}>
              {remove(t("settings-apps-drive-remove-app", { drive: name }), "takeDrive", { drive: drive.drive, uuid: drive.uuid })}
            </Row>
          );
        })}
      </Group>
    </Section>
  );
}

export function chooseDrive(app: string, drives: PluggedDrive[], give: (choice: object) => void) {
  openDialog((close) => {
    const [readOnly, setReadOnly] = createSignal(false);
    const pick = ({ drive, uuid }: PluggedDrive) => {
      close();
      give({ drive, uuid, readOnly: readOnly() });
    };
    return (
      <Dialog title={t("settings-apps-drive-give-title", { app })} size="medium" onClose={close}>
        {drives.length > 0 && (
          <Group>
            <SwitchRow label={t("settings-apps-drive-read-only")} checked={readOnly} onChange={setReadOnly} />
          </Group>
        )}
        <Group>
          {!drives.length && <Row label={t("settings-apps-drive-none")} />}
          {drives.map((drive) => (
            <Row icon="hard-drive" label={driveName(drive)} onClick={() => pick(drive)}>
              {drive.label && <view class="text-body text-muted">{bytes(drive.size)}</view>}
            </Row>
          ))}
        </Group>
      </Dialog>
    );
  });
}
