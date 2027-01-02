import { createSignal, createTask } from "@lantharos/adler";
import { Button, Dialog, openDialog, Problem, t, Tiles } from "@lantharos/kontur";
import { encrypt as encryptFiles, refresh, type Entry, type SecurityKey } from "../commands.ts";
import { path } from "../folder/entries.ts";
import { addKey } from "./addKey.tsx";
import { showRecovery } from "./recovery.tsx";
import { AddTile, Beside, KeyTile, newPassword, Sealed } from "./sealed.tsx";

export const encrypt = (entries: Entry[]) => openDialog((close) => <Encrypt entries={entries} close={close} />);

function Encrypt({ entries, close }: { entries: Entry[]; close: () => void }) {
  const count = entries.length;
  const password = newPassword();
  const [keys, change] = createSignal<SecurityKey[]>([]);
  const ready = () => password.ready() || (!password.value() && keys().length > 0);
  const paths = entries.map(path);
  const job = createTask(async () => {
    const recovery = await encryptFiles(paths, password.value() || null, keys());
    close();
    void refresh();
    if (recovery) showRecovery(recovery, paths);
  });
  const submit = () => {
    if (ready() && !job.busy()) void job.run();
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
      <Beside picture={<Sealed entries={entries} locked={ready} />}>{password.fields(submit, true)}</Beside>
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
      <Problem text={() => job.error()?.message} />
    </Dialog>
  );
}
