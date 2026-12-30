import type { Child } from "@lantharos/adler";
import { Button } from "../controls/button.tsx";
import { t } from "../theme/locale.ts";
import { Dialog } from "./dialog.tsx";
import { openDialog } from "./dialogs.tsx";

/** Says something that has to be read, such as why a thing didn’t work. */
export function showMessage(title: string, text: Child) {
  return openDialog((close) => (
    <Dialog title={title} onClose={close} actions={<Button label={t("ui-dialog-done")} primary onClick={close} />}>
      <view class="text-body text-muted">{text}</view>
    </Dialog>
  ));
}
