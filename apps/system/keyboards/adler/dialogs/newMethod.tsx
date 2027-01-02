import { createSignal } from "@lantharos/adler";
import { Button, Dialog, openDialog, t, TextField } from "@lantharos/kontur";
import { complain } from "../state/notice.ts";
import { openPage } from "../state/page.ts";
import { ask } from "../state/request.ts";
import type { Method } from "../types.ts";

function NewMethod({ close }: { close: () => void }) {
  const [name, setName] = createSignal("");
  const [busy, work] = createSignal(false);
  const ready = () => !!name().trim();
  async function make(kind: "create" | "import", given: object = {}) {
    if (busy()) return;
    work(true);
    try {
      const method = await ask<Method | null>("methods", kind, given);
      if (method) {
        close();
        void openPage({ kind: "method", id: method.id });
      }
    } catch (error) {
      complain(error);
    } finally {
      work(false);
    }
  }
  const create = () => ready() && void make("create", { name: name().trim() });
  return (
    <Dialog
      title={t("keyboards-new-method")}
      onClose={close}
      actions={
        <>
          <Button label={t("keyboards-import-file")} disabled={busy} onClick={() => void make("import")} />
          <view class="grow" />
          <Button primary label={t("keyboards-create")} disabled={() => !ready() || busy()} onClick={create} />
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
