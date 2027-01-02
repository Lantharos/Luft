import { createSignal } from "@lantharos/adler";
import { Checkbox, Labelled, openDialog, PasswordField, t } from "@lantharos/kontur";
import { volumeName } from "../../format.ts";
import { volumeOf } from "../../state/drives.ts";
import { ask } from "../../state/request.ts";
import type { Outcome, Volume } from "../../state/types.ts";
import { createJob, run } from "../../state/work.ts";
import { Form } from "../ask/form.tsx";

const unlock = (volume: Volume, passphrase: string | null, remember: boolean) =>
  ask<Outcome<boolean>>("encryption", "unlock", { block: volume.block, passphrase, remember });

function UnlockDialog({ volume, close }: { volume: Volume; close: () => void }) {
  const [passphrase, write] = createSignal("");
  const [remember, setRemember] = createSignal(false);
  const job = createJob(volume.block);
  const submit = () => {
    if (!passphrase()) return;
    void job.attempt(async () => {
      const outcome = await unlock(volume, passphrase(), remember());
      if ("wrongKey" in outcome) job.explain(t("disks-unlock-wrong"));
      else close();
    });
  };
  return (
    <Form
      told
      title={t("disks-unlock-title", { name: volumeName(volume) })}
      action={t("disks-action-unlock")}
      ready={() => !!passphrase()}
      exists={() => !!volumeOf(volume.block)}
      {...{ job, submit, close }}
    >
      <Labelled label={t("disks-passphrase")} problem={job.problem}>
        <PasswordField
          autoFocus
          label={t("disks-passphrase")}
          placeholder=""
          value={passphrase}
          onChange={write}
          onSubmit={submit}
        />
      </Labelled>
      <Checkbox label={t("disks-remember")} checked={remember} onChange={setRemember} />
    </Form>
  );
}

/** Unlocks a partition with what Luft knows, or asks for its passphrase. */
export const openUnlock = (volume: Volume) =>
  run(volume.block, async () => {
    const outcome = await unlock(volume, null, false);
    if (!("done" in outcome && outcome.done)) openDialog((close) => <UnlockDialog volume={volume} close={close} />);
  });
