import { createSignal, type Accessor } from "@lantharos/adler";
import { Button, Dialog, type Keeping, KeepKey, openDialog, Problem, Selectable, t } from "@lantharos/kontur";
import { printRecoveryKey, saveRecoveryKey } from "../../commands.ts";
import { createJob } from "../../state/work.ts";

/** A recovery key with the ways to keep it, and whether it’s been kept. */
export function createKept(secret: Accessor<string>, name: string) {
  const [running, start] = createSignal<Keeping | null>(null);
  const [kept, keep] = createSignal<Keeping | null>(null);
  const { busy, problem, run } = createJob("recovery-key", async (how: Keeping) => {
    start(how);
    const keepKey = how === "save" ? saveRecoveryKey : printRecoveryKey;
    if (await keepKey(secret(), name)) keep(how);
  });
  return {
    kept,
    busy,
    sheet: () => (
      <>
        <view class="rounded-group bg-raised px-4 py-3.5">
          <Selectable style={{ fontSize: 15, fontWeight: 600 }}>{secret()}</Selectable>
        </view>
        <KeepKey secret={secret()} running={() => (busy() ? running() : null)} kept={kept} onKeep={run} />
        <Problem text={problem} />
      </>
    ),
  };
}

interface RecoveryKey {
  secret: string;
  name: string;
  /** Has to be kept before the dialog closes. */
  fresh: boolean;
}

function RecoveryKeyDialog({ secret, name, fresh, close }: RecoveryKey & { close: () => void }) {
  const key = createKept(() => secret, name);
  const ready = () => !key.busy() && (!fresh || !!key.kept());
  const leave = () => ready() && close();
  return (
    <Dialog
      size="medium"
      title={t("disks-recovery-key-title", { name })}
      onClose={leave}
      actions={<Button primary label={t("disks-done")} disabled={() => !ready()} onClick={leave} />}
    >
      <view class="text-body text-muted">{t("disks-recovery-key-description")}</view>
      {key.sheet()}
    </Dialog>
  );
}

export const openRecoveryKey = (key: RecoveryKey) =>
  openDialog((close) => <RecoveryKeyDialog {...key} close={close} />);
