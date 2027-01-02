import { createMemo, createSignal } from "@lantharos/adler";
import { bytes, Checkbox, Labelled, openDialog, t, TextField, Tiles, ToggleTile } from "@lantharos/kontur";
import { DrivePicture } from "../../drawings/drive.tsx";
import { builtIn, inner, tooLong, volumeName } from "../../format.ts";
import { available, driveOf, volumeOf } from "../../state/drives.ts";
import { ask } from "../../state/request.ts";
import type { Drive, Filesystem, Format, Volume } from "../../state/types.ts";
import { createJob } from "../../state/work.ts";
import { Form } from "../ask/form.tsx";
import { createTypedName } from "../ask/typedName.tsx";
import { createPassphrase } from "../encryption/newPassphrase.tsx";
import { Purpose, type Use } from "./purpose.tsx";

const ENCRYPTABLE: Filesystem[] = ["ext4", "btrfs", "xfs", "f2fs"];
/** What an old partition table can’t reach past. */
const LARGE = 2 * 1024 ** 4;

interface FormatProps {
  drive: Drive;
  /** Left out for the whole drive. */
  volume?: Volume;
}

const erase = (format: Format, older: boolean, { drive, volume }: FormatProps) =>
  volume
    ? ask("volumes", "format", { block: volume.block, format })
    : ask("drives", "format", { block: drive.block, size: drive.size, older, format });

function FormatDialog({ drive, volume, close }: FormatProps & { close: () => void }) {
  const [filesystem, choose] = createSignal<Filesystem>(drive.removable ? "exfat" : "ext4");
  const [use, setUse] = createSignal<Use>(drive.removable ? "everywhere" : "linux");
  const [older, setOlder] = createSignal(false);
  const [name, setName] = createSignal(volume ? inner(volume).label : "");
  const [encrypt, setEncrypt] = createSignal(false);
  const [overwrite, setOverwrite] = createSignal(false);
  const [remember, setRemember] = createSignal(false);
  const passphrase = createPassphrase({ label: t("disks-passphrase"), confirm: t("disks-passphrase-confirm") });
  const job = createJob(volume?.block ?? drive.block);
  const encryptable = createMemo(() => ENCRYPTABLE.includes(filesystem()));
  const encrypted = () => encrypt() && encryptable();
  const label = () => name().trim();
  const ready = () =>
    available(filesystem()) &&
    !tooLong(label(), filesystem()) &&
    (!encrypted() || passphrase.ready()) &&
    typed.matches();
  const submit = () => {
    if (!ready()) return;
    const format: Format = {
      filesystem: filesystem(),
      label: label(),
      passphrase: encrypted() ? passphrase.value() : null,
      remember: encrypted() && remember(),
      erase: overwrite(),
    };
    void job.attempt(() => erase(format, drive.removable || older(), { drive, volume }).then(close));
  };
  const typed = createTypedName(!volume && builtIn(drive) ? drive.name : undefined, submit);
  return (
    <Form
      destructive
      size="medium"
      title={t(volume ? "disks-format-partition-title" : "disks-format-drive-title")}
      action={t("disks-format-action")}
      exists={() => !!(volume ? volumeOf(volume.block) : driveOf(drive.id))}
      last={typed.field}
      {...{ job, ready, submit, close }}
    >
      <view class="items-center gap-4">
        <DrivePicture small kind={drive.kind} />
        <view class="grow w-0 text-body text-muted">
          {volume
            ? t("disks-format-partition-loss", { name: volumeName(volume), drive: drive.name })
            : t("disks-format-drive-loss", { drive: drive.name, size: bytes(drive.size) })}
        </view>
      </view>
      <Labelled label={t("disks-name")} problem={() => tooLong(label(), filesystem())}>
        <TextField
          label={t("disks-name")}
          placeholder={t("disks-untitled")}
          value={name}
          onChange={setName}
          onSubmit={submit}
        />
      </Labelled>
      <Purpose current={filesystem} {...{ choose, use, setUse }} />
      {() => (
        <Tiles fill>
          {encryptable() && (
            <ToggleTile
              icon="lock"
              label={t("disks-format-encrypt")}
              hint={t("disks-format-encrypt.tooltip")}
              checked={encrypt}
              onChange={setEncrypt}
            />
          )}
          <ToggleTile
            icon="eraser"
            label={t("disks-format-overwrite")}
            hint={t("disks-format-overwrite.tooltip")}
            checked={overwrite}
            onChange={setOverwrite}
          />
          {!volume && !drive.removable && drive.size < LARGE && use() === "other" && (
            <ToggleTile
              icon="cpu"
              label={t("disks-format-older")}
              hint={t("disks-format-older.tooltip")}
              checked={older}
              onChange={setOlder}
            />
          )}
        </Tiles>
      )}
      {() =>
        encrypted() && (
          <>
            {passphrase.fields(submit, true)}
            <Checkbox label={t("disks-remember")} checked={remember} onChange={setRemember} />
          </>
        )
      }
    </Form>
  );
}

export const openFormat = (drive: Drive, volume?: Volume) =>
  openDialog((close) => <FormatDialog drive={drive} volume={volume} close={close} />);
