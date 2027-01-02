import { createSignal } from "@lantharos/adler";
import { Labelled, openDialog, PasswordField, t } from "@lantharos/kontur";
import { volumeName } from "../../format.ts";
import { volumeOf } from "../../state/drives.ts";
import { ask } from "../../state/request.ts";
import type { Outcome, Volume } from "../../state/types.ts";
import { createJob } from "../../state/work.ts";
import { Form } from "../ask/form.tsx";
import { createPassphrase } from "./newPassphrase.tsx";

function PassphraseDialog({ volume, close }: { volume: Volume; close: () => void }) {
  const [current, write] = createSignal("");
  const next = createPassphrase({ label: t("disks-passphrase-new"), confirm: t("disks-passphrase-new-confirm") });
  const job = createJob(volume.block);
  const ready = () => !!current() && next.ready();
  const submit = () => {
    if (!ready()) return;
    void job.attempt(async () => {
      const given = { block: volume.block, current: current(), next: next.value() };
      const outcome = await ask<Outcome<null>>("encryption", "changePassphrase", given);
      if ("wrongKey" in outcome) job.explain(t("disks-passphrase-current-wrong"));
      else close();
    });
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
