import { Button, t, ToolbarButton } from "@lantharos/kontur";
import { openApply } from "../dialogs/editor/apply.tsx";
import { leaveEditor } from "../dialogs/editor/discard.tsx";
import { steps, undo } from "./plan.ts";

export function EditorActions() {
  return (
    <view class="items-center gap-2 mr-2">
      {() => steps().length > 0 && <ToolbarButton icon="undo-2" label={t("disks-editor-undo")} onClick={undo} />}
      {() => <Button label={t(steps().length ? "disks-cancel" : "disks-done")} onClick={() => leaveEditor()} />}
      {() => steps().length > 0 && <Button primary label={t("disks-editor-apply")} onClick={openApply} />}
    </view>
  );
}
