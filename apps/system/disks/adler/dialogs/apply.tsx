import { Button, colors, Dialog, Icon, openDialog, t } from "@luft/kontur";
import type { Step } from "../editor/model.ts";
import { described, steps } from "../editor/plan.ts";
import { drive } from "../state/drives.ts";

const icons: Record<Step["kind"], string> = {
  create: "plus",
  delete: "trash-2",
  place: "move-horizontal",
  format: "eraser",
  change: "pencil",
};

function ApplyDialog({ close }: { close: () => void }) {
  const changes = described();
  const loses = changes.some(({ loss }) => loss);
  return (
    <Dialog
      title={t("disks-apply-title", { count: changes.length, name: drive()!.name })}
      size="medium"
      onClose={close}
      actions={
        <>
          <Button label={t("disks-cancel")} onClick={close} />
          <Button primary destructive={loses} label={t("disks-editor-apply")} onClick={close} />
        </>
      }
    >
      <view class="flex-col gap-3">
        {changes.map(({ sentence, loss }, index) => (
          <view class="items-start gap-3">
            <view class="h-5 items-center">
              <Icon name={icons[steps()[index]!.kind]} size={16} color={loss ? colors.danger : colors.muted} />
            </view>
            <view class="grow w-0 flex-col gap-0.5">
              <view class="text-body">{sentence}</view>
              {loss && <view class="text-caption text-danger">{loss}</view>}
            </view>
          </view>
        ))}
      </view>
      <view class="text-body text-muted">
        {t(changes.some(({ unmounts }) => unmounts) ? "disks-apply-final-unmounts" : "disks-apply-final")}
      </view>
    </Dialog>
  );
}

export const openApply = () => openDialog((close) => <ApplyDialog close={close} />);
