import { createSignal } from "@lantharos/adler";
import { Labelled, openDialog, PasswordField, t } from "@lantharos/kontur";
import { changePassphrase, type Volume } from "../../commands.ts";
import { volumeName } from "../../format.ts";
import { volumeOf } from "../../state/drives.ts";
import { createJob } from "../../state/work.ts";
import { Form } from "../ask/form.tsx";
import { createPassphrase } from "./newPassphrase.tsx";

function PassphraseDialog({ volume, close }: { volume: Volume; close: () => void }) {
  const [current, write] = createSignal("");
  const next = createPassphrase({ label: t("disks-passphrase-new"), confirm: t("disks-passphrase-new-confirm") });
  const job = createJob(volume.block, async () => {
    const outcome = await changePassphrase(volume.block, current(), next.value());
    if (!outcome) return;
    if ("wrongKey" in outcome) throw new Error(t("disks-passphrase-current-wrong"));
    close();
  });
  const ready = () => !!current() && next.ready();
  const submit = () => {
    if (ready()) job.run();
  };
  return (
    <Form
      told
      title={t("disks-passphrase-change-title", { name: volumeName(volume) })}
      action={t("disks-passphrase-change-action")}
      exists={() => !!volumeOf(volume.block)}
      {...{ job, ready, submit, close }}
    >
      <Labelled label={t("disks-passphrase-current")} problem={job.problem}>
        <PasswordField
          autoFocus
          label={t("disks-passphrase-current")}
          placeholder=""
          value={current}
          onChange={write}
          onSubmit={submit}
        />
      </Labelled>
      {next.fields(submit)}
    </Form>
  );
}

export const openPassphrase = (volume: Volume) =>
  openDialog((close) => <PassphraseDialog volume={volume} close={close} />);
