import { createSignal, type Accessor } from "@lantharos/adler";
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
import { preview, type Response } from "../store/data.ts";
import type { Send } from "./panel.tsx";

interface Drive {
  uuid: string;
  drive: string;
  label: string;
  size: number;
  readOnly?: boolean;
  pluggedIn?: boolean;
}

export interface Places {
  restart: boolean | null;
  folders: { path: string; readOnly: boolean }[];
  drives: Drive[];
  available: Response<Drive[]>;
}

const driveName = (drive: Drive) => drive.label || t("app-places-drive-unnamed", { size: bytes(drive.size) });

interface GiveProps {
  name: string;
  available: Accessor<Response<Drive[]>>;
  give: (drive: Drive) => void;
  close: () => void;
}

function Give({ name, available, give, close }: GiveProps) {
  const [readOnly, limit] = createSignal(true);
  return (
    <Dialog title={t("app-places-give-title", { name })} onClose={close}>
      {() => {
        const { data, error } = available();
        return data?.length ? (
          <>
            <ToggleTile icon="eye" label={t("app-places-read-only-switch")} checked={readOnly} onChange={limit} />
            <view class="flex-col gap-2">
              {data.map((drive) => (
                <NavTile
                  icon="hard-drive"
                  label={driveName(drive)}
                  value={drive.label && bytes(drive.size)}
                  onClick={() => {
                    close();
                    give({ ...drive, readOnly: readOnly() });
                  }}
                />
              ))}
            </view>
          </>
        ) : (
          <view class="text-body text-muted">{error ?? t("app-places-no-drives")}</view>
        );
      }}
    </Dialog>
  );
}

interface LocationsProps {
  name: string;
  data: Places;
  /** The drives there are to give, which can change while someone chooses. */
  available: Accessor<Response<Drive[]>>;
  send: Send;
}

/** The drives and folders an app was given on top of what its sandbox allows. */
export function Locations({ name, data, available, send }: LocationsProps) {
  const off = () => !!preview();
  const place = (icon: IconName, label: string, notes: (string | false)[], stop: () => void) => (
    <NavTile
      icon={icon}
      label={label}
      value={notes.filter(Boolean).join(" · ")}
      trailing={
        !off() && (
          <view style={{ margin: [0, -8, 0, 0] }}>
            <IconButton icon="x" size={16} label={t("app-places-stop-sharing", { place: label })} onClick={stop} />
          </view>
        )
      }
    />
  );
  return (
    <Sections>
      <Section
        title={t("app-places-drives")}
        action={
          <Button
            label={t("app-places-give-drive")}
            disabled={off}
            onClick={() =>
              openDialog((close) => (
                <Give name={name} available={available} give={(drive) => send("give", drive)} close={close} />
              ))
            }
          />
        }
      >
        {data.drives.map((drive) =>
          place(
            "hard-drive",
            driveName(drive),
            [
              drive.readOnly ? t("app-places-read-only") : bytes(drive.size),
              !drive.pluggedIn && t("app-places-unplugged"),
            ],
            () => send("take", drive),
          ),
        )}
      </Section>
      <Section
        title={t("app-places-folders")}
        action={
          <Button
            label={t("app-places-add-folder")}
            disabled={off}
            onClick={() => send("pick", { title: t("app-places-choose-folder") })}
          />
        }
      >
        {data.folders.map((folder) =>
          place(
            "folder",
            folder.path.split("/").at(-1) || folder.path,
            [folder.path, folder.readOnly && t("app-places-read-only")],
            () => send("remove", folder),
          ),
        )}
      </Section>
    </Sections>
  );
}
