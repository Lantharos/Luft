import { createSignal } from "@lantharos/adler";
import { Button, Dialog, KeepKey, materials, openDialog, t, type Keeping } from "@lantharos/kontur";
import { task } from "../connections/state.tsx";
import { Characters, Problem } from "./sealed.tsx";

/** Shows the only thing that opens files once their password and keys are lost. */
export const showRecovery = (key: string, opens: string[]) =>
  openDialog((close) => {
    const job = task("vault");
    const [running, start] = createSignal<Keeping | null>(null);
    const [kept, keep] = createSignal<Keeping | null>(null);
    const save = (how: Keeping) => {
      start(how);
      if (how === "print") job.run<boolean>({ action: "print", key }, (printed) => printed && keep(how));
      else
        job.run<{ saved: boolean; besideWhatItOpens: boolean }>({ action: "save", key, opens }, (result) => {
          if (result.besideWhatItOpens) job.fail(t("rover-recovery-beside"));
          else if (result.saved) keep(how);
        });
    };
    return (
      <Dialog
        size="medium"
        title={t("rover-recovery-title")}
        onClose={() => (kept() ? !job.busy() && close() : job.fail(t("rover-vault-confirm-recovery")))}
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
        <KeepKey secret={key} running={() => (job.busy() ? running() : null)} kept={kept} onKeep={save} />
        <Problem text={job.error} />
      </Dialog>
    );
  });
