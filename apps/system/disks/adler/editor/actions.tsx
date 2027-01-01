import { Button, t, ToolbarButton } from "@luft/kontur";
import { openApply } from "../dialogs/apply.tsx";
import { edit } from "../state/drives.ts";
import { forget, steps, undo } from "./plan.ts";

export function EditorActions() {
  const done = () => {
    forget();
    edit(false);
  };
  return (
    <view class="items-center gap-2 mr-2">
      {() => steps().length > 0 && <ToolbarButton icon="undo-2" label={t("disks-editor-undo")} onClick={undo} />}
      {() => <Button label={t(steps().length ? "disks-cancel" : "disks-done")} onClick={done} />}
      {() => steps().length > 0 && <Button primary label={t("disks-editor-apply")} onClick={openApply} />}
    </view>
  );
}
