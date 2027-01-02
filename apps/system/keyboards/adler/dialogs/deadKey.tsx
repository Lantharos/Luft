import { Dialog, Labelled, notifyError, openDialog, t, TextField } from "@lantharos/kontur";
import type { LayoutEditor } from "../layout/editor.ts";

type Detail = "name" | "symbol" | "spacing";

/** What a dead key is called, shows on its key, and types with Space. */
export function openDeadDetails(editor: LayoutEditor, keysym: string) {
  openDialog((close) => {
    const field = (detail: Detail, label: string, first = false) => (
      <Labelled label={label}>
        <TextField
          autoFocus={first}
          selectAll={first}
          label={label}
          placeholder=""
          value={() => editor.own(keysym)?.[detail] ?? ""}
          onChange={(text) => void editor.changeDead(detail, keysym, (dead) => ({ ...dead, [detail]: text })).catch(notifyError)}
          onSubmit={close}
        />
      </Labelled>
    );
    return (
      <Dialog title={() => editor.own(keysym)?.name || t("keyboards-dead-new")} onClose={close}>
        {field("name", t("keyboards-name"), true)}
        <view class="gap-3">
          <view class="grow w-0 flex-col">{field("symbol", t("keyboards-dead-symbol"))}</view>
          <view class="grow w-0 flex-col">{field("spacing", t("keyboards-dead-spacing"))}</view>
        </view>
      </Dialog>
    );
  });
}
