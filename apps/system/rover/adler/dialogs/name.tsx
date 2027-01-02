import { createSignal } from "@lantharos/adler";
import { Button, Dialog, Icon, TextField, t } from "@lantharos/kontur";
import type { DialogState } from "../files/state.ts";
import { fileColor, folderColor } from "../listing/types.ts";
import type { Browser } from "../model.ts";

export function Name({ app, edit }: { app: Browser; edit: Extract<DialogState, { type: "file" | "folder" }> }) {
  const [value, setValue] = createSignal(t("rover-default-" + edit.type + "-name"));
  const title = t("rover-new-" + edit.type);
  const invalid = () => !value().trim() || [".", ".."].includes(value()) || value().includes("/");
  function submit() {
    if (!invalid()) app.execute({ action: edit.type, name: value() });
  }
  return (
    <Dialog
      title={title}
      onClose={app.close}
      actions={
        <>
          <Button label={t("ui-dialog-cancel")} onClick={app.close} />
          <Button label={t("rover-create")} primary onClick={submit} disabled={invalid} />
        </>
      }
    >
      <view class="items-center gap-3">
        <view class="size-11 shrink-0 items-center justify-center">
          <Icon
            name={edit.type === "folder" ? "folder" : "text-x-generic"}
            color={edit.type === "folder" ? folderColor : fileColor}
            size={36}
          />
        </view>
        <TextField
          label={title}
          value={value}
          onChange={setValue}
          autoFocus
          selectAll
          onSubmit={submit}
          onCancel={app.close}
        />
      </view>
    </Dialog>
  );
}
