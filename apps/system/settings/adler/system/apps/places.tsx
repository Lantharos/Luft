import { chooseFolder, createSignal, type Accessor } from "@lantharos/adler";
import { Button, bytes, Dialog, Group, IconButton, openDialog, Row, Section, SwitchRow, t } from "@lantharos/kontur";
import { giveDrive, giveFolder, readPluggedDrives, takeDrive, takeFolder, type AppAccess } from "../../commands";

type PluggedDrive = Awaited<ReturnType<typeof readPluggedDrives>>[number];

const driveName = (drive: Pick<PluggedDrive, "label" | "size">) =>
  drive.label || t("settings-apps-drive-unnamed", { size: bytes(drive.size) });

interface PlacesProps {
  app: AppAccess;
  /** Does something about the app’s access, and shows what went wrong in its dialog. */
  change: (work: () => Promise<unknown>) => void;
  preview: boolean;
  busy: Accessor<boolean>;
}

export function Places({ app, change, preview, busy }: PlacesProps) {
  const { id, name } = app;
  const remove = (label: string, take: () => Promise<unknown>) =>
    !preview && <IconButton icon="x" label={label} disabled={busy} onClick={() => change(take)} />;
  const add = (label: string, give: () => Promise<unknown>) => {
    const [giving, wait] = createSignal(false);
    const start = () => {
      wait(true);
      return give().finally(() => wait(false));
    };
    return !preview && <Button label={label} busy={giving} disabled={busy} onClick={() => change(start)} />;
  };
  const offerDrives = async () => {
    const drives = await readPluggedDrives(id);
    chooseDrive(name, drives, ({ uuid, drive }, readOnly) =>
      change(() => giveDrive({ app: id, uuid, drive, readOnly })),
    );
  };
  const folder = (path: string, readOnly: boolean) => (
    <Row label={path} icon="folder" detail={readOnly && t("settings-apps-folder-read-only")}>
      {remove(t("settings-apps-folder-remove-app", { folder: path }), () => takeFolder(id, path))}
    </Row>
  );
  const giveChosen = async () => {
    const folder = await chooseFolder({ title: t("settings-apps-folder-title") });
    if (folder) await giveFolder(id, folder);
  };
  return (
    <Section title={t("settings-apps-places")}>
      <Group>
        <Row label={t("settings-apps-folders")} detail={t("settings-apps-folders-hint")}>
          {add(t("settings-apps-folder-add"), giveChosen)}
        </Row>
        {app.folders.map((path) => folder(path, false))}
        {app.readOnlyFolders.map((path) => folder(path, true))}
        <Row label={t("settings-apps-drives")} detail={t("settings-apps-drives-hint")}>
          {add(t("settings-apps-drive-give"), offerDrives)}
        </Row>
        {app.drives.map((drive) => {
          const label = driveName(drive);
          const detail = [
            drive.readOnly && t("settings-apps-folder-read-only"),
            !drive.pluggedIn && t("settings-apps-drive-unplugged"),
          ];
          return (
            <Row label={label} icon="hard-drive" detail={detail.filter(Boolean).join(" · ")}>
              {remove(t("settings-apps-drive-remove-app", { drive: label }), () =>
                takeDrive({ app: id, drive: drive.drive, uuid: drive.uuid }),
              )}
            </Row>
          );
        })}
      </Group>
    </Section>
  );
}

function chooseDrive(app: string, drives: PluggedDrive[], give: (drive: PluggedDrive, readOnly: boolean) => void) {
  openDialog((close) => {
    const [readOnly, setReadOnly] = createSignal(false);
    const pick = (drive: PluggedDrive) => {
      close();
      give(drive, readOnly());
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
