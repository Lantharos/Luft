import { createSignal } from "@lantharos/adler";
import { Button, Dialog, openDialog, t, TextField } from "@lantharos/kontur";
import { createMethod, importMethod } from "../commands.ts";
import { createMaking } from "../state/page.ts";

function NewMethod({ close }: { close: () => void }) {
  const [name, setName] = createSignal("");
  const making = createMaking(close);
  const ready = () => !!name().trim() && !making.busy();
  const create = () => ready() && void making.run(() => createMethod(name().trim()));
  return (
    <Dialog
      title={t("keyboards-new-method")}
      onClose={close}
      actions={
        <>
          <Button label={t("keyboards-import-file")} disabled={making.busy} onClick={() => void making.run(importMethod)} />
          <view class="grow" />
          <Button primary label={t("keyboards-create")} disabled={() => !ready()} onClick={create} />
        </>
      }
    >
      <TextField
        autoFocus
        label={t("keyboards-name")}
        placeholder={t("keyboards-name")}
        value={name}
        onChange={setName}
        onSubmit={create}
      />
    </Dialog>
  );
}

export const openNewMethod = () => void openDialog((close) => <NewMethod close={close} />);
