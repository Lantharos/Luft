import { Button, ConfirmDialog, Dialog, DialogLayer, t } from "@luft/kontur";
import { QuickLook } from "../details/quicklook.tsx";
import { conflict } from "../files/progress.tsx";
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

export function FileDialogs({ app }: { app: Browser }) {
  return (
    <DialogLayer
      current={() => {
        const op = conflict();
        if (op) return () => <Conflict app={app} op={op} />;
        const state = app.dialog();
        return state && (() => render(state));
      }}
    />
  );
  function render(state: DialogState) {
    if (state.type === "renameMany") return <RenameMany app={app} entries={state.entries} />;
    if (state.type === "compress") return <Compress app={app} edit={state} />;
    if (state.type === "permissions") return <Permissions app={app} edit={state} />;
    if (state.type === "multiple") return <Several app={app} entries={state.entries} />;
    if (state.type === "drive") return <Drive app={app} drive={state.drive} />;
    if (state.type === "inspect")
      return state.preview ? <QuickLook app={app} entry={state.entry} /> : <File app={app} entry={state.entry} />;
    if (state.type === "error")
      return (
        <Dialog
          title={t("rover-operation-failed")}
          onClose={app.close}
          actions={<Button primary label={t("ui-dialog-done")} onClick={app.close} />}
        >
          <view class="text-body text-muted">
            {state.message.startsWith("rover-") ? t(state.message) : state.message}
          </view>
        </Dialog>
      );
    if (state.type === "empty")
      return (
        <ConfirmDialog
          title={
            state.all ? t("rover-empty-trash-title") : t("rover-delete-forever-title", { count: state.uris.length })
          }
          detail={t(state.all ? "rover-empty-trash-description" : "rover-delete-forever-description")}
          action={t(state.all ? "rover-empty-trash" : "rover-delete-forever-confirm")}
          onConfirm={() => app.execute({ action: "empty", uris: state.uris })}
          onClose={app.close}
        />
      );
    return <Name app={app} edit={state} />;
  }
}
