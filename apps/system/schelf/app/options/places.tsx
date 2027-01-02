import { chooseFolder, createEffect, createSignal, onCleanup, untrack, type Accessor } from "@lantharos/adler";
import {
  Button,
  bytes,
  Dialog,
  IconButton,
  NavTile,
  openDialog,
  Section,
  Sections,
  t,
  ToggleTile,
  type IconName,
} from "@lantharos/kontur";
import {
  addFolder,
  giveDrive,
  onDrivesChanged,
  places,
  preview,
  removeFolder,
  takeDrive,
  watchDrives,
  type Places,
  type PluggedDrive,
} from "../commands.ts";
import { createOptions, OptionsDialog, Restart, type Options } from "./options.tsx";

const driveName = ({ label, size }: { label: string; size: number }) =>
  label || t("app-places-drive-unnamed", { size: bytes(size) });

interface GiveProps {
  name: string;
  /** What there is to give, which can change while someone chooses. */
  places: Accessor<Places>;
  give: (drive: PluggedDrive, readOnly: boolean) => void;
  close: () => void;
}

function Give({ name, places, give, close }: GiveProps) {
  const [readOnly, limit] = createSignal(true);
  return (
    <Dialog title={t("app-places-give-title", { name })} onClose={close}>
      {() => {
        const { available, problem } = places();
        return available.length ? (
          <>
            <ToggleTile icon="eye" label={t("app-places-read-only-switch")} checked={readOnly} onChange={limit} />
            <view class="flex-col gap-2">
              {available.map((drive) => (
                <NavTile
                  icon="hard-drive"
                  label={driveName(drive)}
                  value={drive.label && bytes(drive.size)}
                  onClick={() => {
                    close();
                    give(drive, readOnly());
                  }}
                />
              ))}
            </view>
          </>
        ) : (
          <view class="text-body text-muted">{problem ?? t("app-places-no-drives")}</view>
        );
      }}
    </Dialog>
  );
}

/** Looks again whenever a drive is plugged in or taken out, once nothing else is being changed. */
function followDrives({ busy, reload }: Options<Places>) {
  const [outdated, mark] = createSignal(false);
  void watchDrives(true);
  onCleanup(() => void watchDrives(false));
  onDrivesChanged(() => mark(true));
  createEffect(() => {
    if (!outdated() || busy()) return;
    mark(false);
    void reload();
  });
}

/** The drives and folders an app was given on top of what its sandbox allows. */
export const openPlaces = (key: string, name: string) =>
  openDialog((close) => <PlacesDialog app={key} name={name} close={close} />);

function PlacesDialog({ app, name, close }: { app: string; name: string; close: () => void }) {
  const options: Options<Places> = createOptions(async () => {
    const found = await places(app);
    return { ...found, restart: untrack(options.value)?.restart ?? false };
  });
  const { change } = options;
  followDrives(options);

  const place = (icon: IconName, label: string, notes: (string | false)[], stop: () => Promise<Places>) => (
    <NavTile
      icon={icon}
      label={label}
      value={notes.filter(Boolean).join(" · ")}
      trailing={
        !preview() && (
          <view style={{ margin: [0, -8, 0, 0] }}>
            <IconButton
              icon="x"
              size={16}
              label={t("app-places-stop-sharing", { place: label })}
              onClick={() => void change(stop)}
            />
          </view>
        )
      }
    />
  );
  const add = async () => {
    const folder = await chooseFolder({ title: t("app-places-choose-folder") });
    return folder === null ? null : addFolder(app, folder);
  };
  const give = ({ uuid, drive }: PluggedDrive, readOnly: boolean) =>
    void change(() => giveDrive(app, uuid, drive, readOnly));
  return (
    <OptionsDialog
      title={t("app-places")}
      size="medium"
      options={options}
      close={close}
      end={<Restart app={app} name={name} options={options} />}
    >
      {(value) => (
        <Sections>
          <Section
            title={t("app-places-drives")}
            action={
              <Button
                label={t("app-places-give-drive")}
                disabled={preview}
                onClick={() => openDialog((close) => <Give name={name} places={value} give={give} close={close} />)}
              />
            }
          >
            {() =>
              value().drives.map((drive) =>
                place(
                  "hard-drive",
                  driveName(drive),
                  [
                    drive.readOnly ? t("app-places-read-only") : bytes(drive.size),
                    !drive.pluggedIn && t("app-places-unplugged"),
                  ],
                  () => takeDrive(app, drive.uuid, drive.drive),
                ),
              )
            }
          </Section>
          <Section
            title={t("app-places-folders")}
            action={
              <Button
                label={t("app-places-add-folder")}
                disabled={preview}
                onClick={() => void change(add)}
              />
            }
          >
            {() =>
              value().folders.map(({ path, readOnly }) =>
                place(
                  "folder",
                  path.split("/").at(-1) || path,
                  [path, readOnly && t("app-places-read-only")],
                  () => removeFolder(app, path),
                ),
              )
            }
          </Section>
        </Sections>
      )}
    </OptionsDialog>
  );
}
