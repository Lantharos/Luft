import { createSignal } from "@lantharos/adler";
import { Button, closeDialogs, Dialog, KeepKey, type Keeping, t } from "@lantharos/kontur";
import { step, task } from "../../system/computer/action";
import { createWordCheck, RecoveryWords, WORDS } from "./words.tsx";

interface KeySheet {
  key: string;
  description: string;
  title: string;
  next?: () => void;
  /** Has to be kept before the dialog can close. */
  required?: boolean;
  /** Asks for a few of the words before going on. */
  verify?: boolean;
  copyable?: boolean;
}

function checkWritten(sheet: KeySheet) {
  step(() => {
    const check = createWordCheck(sheet.key.split(" "));
    const back = () => showKey(sheet);
    const next = () => {
      if (check.ready()) (sheet.next ?? closeDialogs)();
    };
    return (
      <Dialog
        title={t("ui-recovery-key-check-title")}
        onClose={back}
        actions={
          <>
            <Button label={t("settings-key-back")} onClick={back} />
            <Button primary disabled={() => !check.ready()} label={t("ui-dialog-continue")} onClick={next} />
          </>
        }
      >
        {check.fields(next)}
      </Dialog>
    );
  });
}

export function showKey(sheet: KeySheet) {
  step(() => {
    const job = task();
    const [kept, keep] = createSignal<Keeping | null>(null);
    const [running, start] = createSignal<Keeping | null>(null);
    const words = sheet.key.split(" ");
    const whole = words.length === WORDS;
    const save = (action: Keeping) => {
      start(action);
      job.run<boolean>({ action, key: sheet.key }, (ok) => {
        if (!ok) return;
        if (sheet.verify) checkWritten(sheet);
        else keep(action);
      });
    };
    const ready = () => !!kept() || !(sheet.required || sheet.next);
    const finish = () => {
      if (job.busy()) return;
      if (sheet.required && !ready()) job.fail(t("settings-finish-key"));
      else closeDialogs();
    };
    return (
      <Dialog
        size="medium"
        title={sheet.title}
        onClose={finish}
        actions={
          <>
            {whole && (
              <Button label={t("ui-recovery-key-written")} disabled={job.busy} onClick={() => checkWritten(sheet)} />
            )}
            <Button
              label={t(sheet.next ? "ui-dialog-continue" : "settings-about-done")}
              disabled={() => !ready() || job.busy()}
              primary
              onClick={sheet.next ?? closeDialogs}
            />
          </>
        }
      >
        <view class="text-body text-muted">{sheet.description}</view>
        {whole ? (
          <RecoveryWords words={words} />
        ) : (
          <view class="bg-raised rounded-group p-4 text-label font-semibold">{sheet.key}</view>
        )}
        <KeepKey
          secret={sheet.key}
          running={() => (job.busy() ? running() : null)}
          kept={kept}
          onKeep={save}
          copyable={sheet.copyable !== false}
        />
        {job.problem}
      </Dialog>
    );
  });
}
