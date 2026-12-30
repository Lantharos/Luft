import { Button, Dialog, DialogLayer, t } from "@luft/kontur";
import { Drive, Multiple, Properties } from "../details/properties.tsx";
import { QuickLook } from "../details/quicklook.tsx";
import { Conflict, conflict } from "../files/progress.tsx";
import type { DialogState } from "../files/state.ts";
import type { Browser } from "../model.ts";
import { Compress, Permissions } from "./edits.tsx";
import { Name } from "./name.tsx";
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
    if (state.type === "multiple") return <Multiple app={app} entries={state.entries} />;
    if (state.type === "drive") return <Drive app={app} drive={state.drive} />;
    if (state.type === "inspect")
      return state.preview ? <QuickLook app={app} entry={state.entry} /> : <Properties app={app} entry={state.entry} />;
    if (state.type === "error")
      return (
        <Dialog
          title={t("rover-operation-failed")}
          onClose={app.close}
          actions={<Button label={t("ui-dialog-close")} onClick={app.close} />}
        >
          <view class="text-body">{state.message.startsWith("rover-") ? t(state.message) : state.message}</view>
        </Dialog>
      );
    if (state.type === "empty")
      return (
        <Dialog
          title={
            state.all ? t("rover-empty-trash-title") : t("rover-delete-forever-title", { count: state.uris.length })
          }
          onClose={app.close}
          actions={
            <>
              <Button label={t("ui-dialog-cancel")} onClick={app.close} />
              <Button
                label={t(state.all ? "rover-empty-trash" : "rover-delete-forever-confirm")}
                primary
                destructive
                onClick={() => app.execute({ action: "empty", uris: state.uris })}
              />
            </>
          }
        >
          <view class="text-body">
            {t(state.all ? "rover-empty-trash-description" : "rover-delete-forever-description")}
          </view>
        </Dialog>
      );
    return <Name app={app} edit={state} />;
  }
}
