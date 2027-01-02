import { createSignal } from "@lantharos/adler";
import { Labelled, openDialog, t, TextField } from "@lantharos/kontur";
import { renameVolume, type Volume } from "../../commands.ts";
import { inner, tooLong, volumeName } from "../../format.ts";
import { volumeOf } from "../../state/drives.ts";
import { createJob } from "../../state/work.ts";
import { Form } from "../ask/form.tsx";

function RenameDialog({ volume, close }: { volume: Volume; close: () => void }) {
  const { block, label, fsType } = inner(volume);
  const [name, write] = createSignal(label);
  const job = createJob(volume.block, async () => {
    if (await renameVolume(block, name().trim())) close();
  });
  const ready = () => name().trim() !== label && !tooLong(name().trim(), fsType);
  const submit = () => {
    if (ready()) job.run();
  };
  return (
    <Form
      title={t("disks-rename-title", { name: volumeName(volume) })}
      action={t("disks-rename-action")}
      exists={() => !!volumeOf(volume.block)}
      {...{ job, ready, submit, close }}
    >
      <Labelled label={t("disks-name")} problem={() => tooLong(name().trim(), fsType)}>
        <TextField autoFocus selectAll label={t("disks-name")} value={name} onChange={write} onSubmit={submit} />
      </Labelled>
    </Form>
  );
}

export const openRename = (volume: Volume) => openDialog((close) => <RenameDialog volume={volume} close={close} />);
