import { createSignal } from "@lantharos/adler";
import { Checkbox, Labelled, openDialog, PasswordField, t } from "@lantharos/kontur";
import { unlock, type Volume } from "../../commands.ts";
import { volumeName } from "../../format.ts";
import { volumeOf } from "../../state/drives.ts";
import { createJob, run } from "../../state/work.ts";
import { Form } from "../ask/form.tsx";

function UnlockDialog({ volume, close }: { volume: Volume; close: () => void }) {
  const [passphrase, write] = createSignal("");
  const [remember, setRemember] = createSignal(false);
  const job = createJob(volume.block, async () => {
    const outcome = await unlock(volume.block, passphrase(), remember());
    if (!outcome) return;
    if ("wrongKey" in outcome) throw new Error(t("disks-unlock-wrong"));
    close();
  });
  const submit = () => {
    if (passphrase()) job.run();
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
    const outcome = await unlock(volume.block, null, false);
    if (outcome && !("done" in outcome && outcome.done))
      openDialog((close) => <UnlockDialog volume={volume} close={close} />);
  });
