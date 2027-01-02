import { untrack } from "@lantharos/adler";
import { ConfirmDialog, openDialog, t } from "@lantharos/kontur";
import { steps } from "../../editor/plan.ts";
import { edit } from "../../state/drives.ts";

/** Stops editing and goes on, once whoever planned something lets go of it. */
export function leaveEditor(then: () => void = () => {}) {
  const leave = () => {
    edit(false);
    then();
  };
  if (!untrack(steps).length) return leave();
  openDialog((close) => (
    <ConfirmDialog
      title={t("disks-discard-title")}
      detail={t("disks-discard-description")}
      confirm={t("disks-discard-action")}
      cancel={t("disks-editor-keep-editing")}
      onConfirm={() => {
        close();
        leave();
      }}
      onClose={close}
    />
  ));
}
