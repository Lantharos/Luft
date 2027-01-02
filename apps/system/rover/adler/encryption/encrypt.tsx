import { createSignal } from "@lantharos/adler";
import { Button, Dialog, openDialog, Problem, t, Tiles } from "@lantharos/kontur";
import { path, task } from "../connections/state.tsx";
import type { Browser, Entry } from "../model.ts";
import { addKey } from "./addKey.tsx";
import { showRecovery } from "./recovery.tsx";
import { AddTile, Beside, KeyTile, newPassword, Sealed } from "./sealed.tsx";
import type { SecurityKey } from "./types.ts";

export const encrypt = (app: Browser, entries: Entry[]) =>
  openDialog((close) => <Encrypt app={app} entries={entries} close={close} />);

function Encrypt({ app, entries, close }: { app: Browser; entries: Entry[]; close: () => void }) {
  const count = entries.length;
  const job = task("vault");
  const password = newPassword();
  const [keys, change] = createSignal<SecurityKey[]>([]);
  const ready = () => password.ready() || (!password.value() && keys().length > 0);
  const paths = entries.map(path);
  const submit = () => {
    if (!ready() || job.busy()) return;
    job.run<string | null>(
      { action: "encrypt", paths, password: password.value() || null, keys: keys() },
      (recovery) => {
        close();
        app.reload();
        if (recovery) showRecovery(recovery, paths);
      },
    );
  };
  return (
    <Dialog
      size="medium"
      title={
        count === 1 ? t("rover-encrypt-title-one", { name: entries[0]!.name }) : t("rover-encrypt-title", { count })
      }
      onClose={() => !job.busy() && close()}
      actions={
        <>
          <Button label={t("ui-dialog-cancel")} disabled={job.busy} onClick={close} />
          <Button primary label={t("rover-encrypt")} disabled={() => !ready()} busy={job.busy} onClick={submit} />
        </>
      }
    >
      <Beside picture={<Sealed app={app} entries={entries} locked={ready} />}>{password.fields(submit, true)}</Beside>
      {() => (
        <Tiles fill>
          {[
            ...keys().map((key) => (
              <KeyTile of={key} remove={() => change((keys) => keys.filter((other) => other !== key))} />
            )),
            <AddTile label={t("rover-encrypt-add-key")} onClick={() => addKey(change)} />,
          ]}
        </Tiles>
      )}
      <Problem text={job.error} />
    </Dialog>
  );
}
