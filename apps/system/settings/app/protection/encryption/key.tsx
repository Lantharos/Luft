import { createSignal } from "@lantharos/adler";
import { Button, closeDialogs, Dialog, KeepKey, type Keeping, t } from "@lantharos/kontur";
import { printRecoveryKey, saveRecoveryKey } from "../../commands";
import { createJob, step } from "../../shared/dialogs";
import { createWordCheck, RecoveryWords } from "./words";

interface KeySheet {
  /** The words, with spaces between them. */
  key: string;
  title: string;
  description: string;
  copyable: boolean;
  /** What the key is for, done once a few of its words were typed back. */
  next: () => Promise<unknown>;
}

function checkWritten(sheet: KeySheet) {
  step(() => {
    const check = createWordCheck(sheet.key.split(" "));
    const job = createJob(async () => {
      await sheet.next();
      closeDialogs();
    });
    const back = () => {
      if (!job.busy()) showKey(sheet);
    };
    const next = () => {
      if (check.ready() && !job.busy()) job.run();
    };
    return (
      <Dialog
        title={t("ui-recovery-key-check-title")}
        onClose={back}
        actions={
          <>
            <Button label={t("settings-key-back")} disabled={job.busy} onClick={back} />
            <Button
              primary
              busy={job.busy}
              disabled={() => !check.ready()}
              label={t("ui-dialog-continue")}
              onClick={next}
            />
          </>
        }
      >
        {check.fields(next)}
        {job.problem}
      </Dialog>
    );
  });
}

/** Shows a new recovery key, and goes on once it was written down, saved or printed. */
export function showKey(sheet: KeySheet) {
  step(() => {
    const { key, title, description, copyable } = sheet;
    const [keeping, keep] = createSignal<Keeping | null>(null);
    const job = createJob(async (how: Keeping) => {
      keep(how);
      if (await (how === "save" ? saveRecoveryKey : printRecoveryKey)(key)) checkWritten(sheet);
    });
    return (
      <Dialog
        size="medium"
        title={title}
        onClose={job.finish}
        actions={
          <Button
            primary
            label={t("ui-recovery-key-written")}
            disabled={job.busy}
            onClick={() => checkWritten(sheet)}
          />
        }
      >
        <view class="text-body text-muted">{description}</view>
        <RecoveryWords words={key.split(" ")} />
        <KeepKey
          secret={key}
          running={() => (job.busy() ? keeping() : null)}
          kept={() => null}
          onKeep={job.run}
          copyable={copyable}
        />
        {job.problem}
      </Dialog>
    );
  });
}
