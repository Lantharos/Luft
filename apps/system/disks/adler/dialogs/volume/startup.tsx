import { createSignal } from "@lantharos/adler";
import { Labelled, openDialog, t, TextField, ToggleTile } from "@lantharos/kontur";
import { inner, volumeName } from "../../format.ts";
import { volumeOf } from "../../state/drives.ts";
import { ask } from "../../state/request.ts";
import type { Volume } from "../../state/types.ts";
import { createJob } from "../../state/work.ts";
import { Form } from "../ask/form.tsx";

const suggested = ({ label, uuid }: Volume) => `/mnt/${(label || uuid).replace(/[^\w.-]+/g, "-")}`;

function StartupDialog({ volume, close }: { volume: Volume; close: () => void }) {
  const contents = inner(volume);
  const { block, startup } = contents;
  const wasReadOnly = !!startup?.options.split(",").includes("ro");
  const [enabled, enable] = createSignal(!!startup);
  const [folder, write] = createSignal(startup?.directory ?? suggested(contents));
  const [readOnly, setReadOnly] = createSignal(wasReadOnly);
  const job = createJob(volume.block);
  const valid = () => !enabled() || /^\/[^\s]+$/.test(folder());
  const changed = () =>
    enabled() !== !!startup || (enabled() && (folder() !== startup?.directory || readOnly() !== wasReadOnly));
  const ready = () => valid() && changed();
  const submit = () => {
    const directory = enabled() ? folder() : null;
    if (ready()) void job.attempt(() => ask("volumes", "startup", { block, directory, readOnly: readOnly() }).then(close));
  };
  return (
    <Form
      title={t("disks-startup-title", { name: volumeName(volume) })}
      action={t("disks-save")}
      exists={() => !!volumeOf(volume.block)}
      {...{ job, ready, submit, close }}
    >
      <ToggleTile icon="power" label={t("disks-startup-enabled")} checked={enabled} onChange={enable} />
      {() =>
        enabled() && (
          <>
            <Labelled label={t("disks-startup-folder")} problem={() => !valid() && t("disks-startup-folder-invalid")}>
              <TextField label={t("disks-startup-folder")} value={folder} onChange={write} onSubmit={submit} />
            </Labelled>
            <ToggleTile icon="lock" label={t("disks-startup-read-only")} checked={readOnly} onChange={setReadOnly} />
          </>
        )
      }
    </Form>
  );
}

export const openStartup = (volume: Volume) => openDialog((close) => <StartupDialog volume={volume} close={close} />);
