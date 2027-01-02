import { createEffect, createMemo, onCleanup, untrack } from "@lantharos/adler";
import { Button, ConfirmDialog, Dialog, openDialog, t } from "@lantharos/kontur";
import { QuickLook } from "../details/quicklook.tsx";
import type { DialogState } from "../files/state.ts";
import type { Browser } from "../model.ts";
import { Compress } from "./compress.tsx";
import { Conflict } from "./conflict.tsx";
import { Name } from "./name.tsx";
import { Permissions } from "./permissions.tsx";
import { Drive } from "./properties/drive.tsx";
import { File } from "./properties/file.tsx";
import { Several } from "./properties/several.tsx";
import { RenameMany } from "./rename.tsx";

function Failed({ message, onClose }: { message: string; onClose: () => void }) {
  return (
    <Dialog
      title={t("rover-operation-failed")}
      onClose={onClose}
      actions={<Button primary label={t("ui-dialog-done")} onClick={onClose} />}
    >
      <view class="text-body text-muted">{message.startsWith("rover-") ? t(message) : message}</view>
    </Dialog>
  );
}

/** Shows the dialog the window is asked for, or else what its work needs to know or couldn’t do. */
export function followDialogs(app: Browser) {
  const asking = createMemo(() => app.jobs().find((job) => job.transfer()?.conflict));
  const dialog = () => {
    const state = app.dialog();
    if (state) return () => render(state);
    const job = asking();
    if (job) return () => <Conflict app={app} job={job} />;
    const [message] = app.failures();
    return message ? () => <Failed message={message} onClose={app.forgetFailure} /> : null;
  };
  createEffect(() => {
    const shown = dialog();
    if (shown) onCleanup(untrack(() => openDialog(shown)));
  });
  function render(state: DialogState) {
    if (state.type === "renameMany") return <RenameMany app={app} entries={state.entries} />;
    if (state.type === "compress") return <Compress app={app} edit={state} />;
    if (state.type === "permissions") return <Permissions app={app} edit={state} />;
    if (state.type === "multiple") return <Several app={app} entries={state.entries} />;
    if (state.type === "drive") return <Drive app={app} drive={state.drive} />;
    if (state.type === "inspect")
      return state.preview ? <QuickLook app={app} entry={state.entry} /> : <File app={app} entry={state.entry} />;
    if (state.type === "empty" || state.type === "delete") {
      const all = state.type === "empty" && state.all;
      return (
        <ConfirmDialog
          title={all ? t("rover-empty-trash-title") : t("rover-delete-forever-title", { count: state.uris.length })}
          detail={t(all ? "rover-empty-trash-description" : "rover-delete-forever-description")}
          confirm={t(all ? "rover-empty-trash" : "rover-delete-forever-confirm")}
          onConfirm={() => app.execute({ action: state.type, uris: state.uris })}
          onClose={app.close}
        />
      );
    }
    return <Name app={app} edit={state} />;
  }
}
