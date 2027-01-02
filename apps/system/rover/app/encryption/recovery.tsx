import { createSignal, createTask } from "@lantharos/adler";
import { Button, Dialog, type Keeping, KeepKey, materials, openDialog, Problem, t } from "@lantharos/kontur";
import { printRecoveryKey, saveRecoveryKey } from "../commands.ts";
import { Characters } from "./sealed.tsx";

/** Shows the only thing that opens files once their password and keys are lost. */
export const showRecovery = (key: string, opens: string[]) =>
  openDialog((close) => {
    const [kept, keep] = createSignal<Keeping | null>(null);
    const [hint, remind] = createSignal("");
    const [running, start] = createSignal<Keeping | null>(null);
    const job = createTask(async (how: Keeping) => {
      start(how);
      remind("");
      if (how === "print") {
        if (await printRecoveryKey(key)) keep(how);
        return;
      }
      const { saved, besideWhatItOpens } = await saveRecoveryKey(key, opens);
      if (besideWhatItOpens) remind(t("rover-recovery-beside"));
      else if (saved) keep(how);
    });
    return (
      <Dialog
        size="medium"
        title={t("rover-recovery-title")}
        onClose={() => (kept() ? !job.busy() && close() : remind(t("rover-vault-confirm-recovery")))}
        actions={<Button primary label={t("rover-vault-recovery-safe")} disabled={job.busy} onClick={close} />}
      >
        <view class="flex-col items-center rounded-group bg-raised pt-7 px-10 overflow-hidden">
          <view
            class="w-full flex-col gap-4 px-6 pt-6 pb-8"
            style={{
              background: "#fffdf8",
              color: "#24221f",
              radius: 6,
              boxShadow: materials.shadow,
              margin: [0, 0, -6, 0],
            }}
          >
            <view class="text-label font-semibold truncate">
              {opens.length === 1
                ? opens[0]!.slice(opens[0]!.lastIndexOf("/") + 1)
                : t("rover-status-items", { count: opens.length })}
            </view>
            <Characters text={key} size={4} />
          </view>
        </view>
        <view class="text-body text-muted">{t("rover-recovery-description")}</view>
        <KeepKey
          secret={key}
          running={() => (job.busy() ? running() : null)}
          kept={kept}
          onKeep={(how) => void job.run(how)}
        />
        <Problem text={() => hint() || job.error()?.message} />
      </Dialog>
    );
  });
