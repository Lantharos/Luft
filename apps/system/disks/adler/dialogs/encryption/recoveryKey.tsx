import { createSignal, type Accessor } from "@lantharos/adler";
import { Button, Dialog, KeepKey, openDialog, Selectable, t, type Keeping } from "@lantharos/kontur";
import { ask } from "../../state/request.ts";
import { createJob } from "../../state/work.ts";
import { Problem } from "../ask/form.tsx";

/** A recovery key with the ways to keep it, and whether it’s been kept. */
export function createKept(secret: Accessor<string>, name: string) {
  const { working, problem, attempt } = createJob("recovery-key");
  const [running, start] = createSignal<Keeping | null>(null);
  const [kept, keep] = createSignal<Keeping | null>(null);
  const onKeep = (how: Keeping) => {
    start(how);
    void attempt(async () => {
      const given = { key: secret(), name };
      if (await ask<boolean>("encryption", how === "save" ? "saveKey" : "printKey", given)) keep(how);
    });
  };
  return {
    kept,
    working,
    sheet: () => (
      <>
        <view class="rounded-group bg-raised px-4 py-3.5">
          <Selectable style={{ fontSize: 15, fontWeight: 600 }}>{secret()}</Selectable>
        </view>
        <KeepKey secret={secret()} running={() => (working() ? running() : null)} kept={kept} onKeep={onKeep} />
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
  const ready = () => !key.working() && (!fresh || !!key.kept());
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
