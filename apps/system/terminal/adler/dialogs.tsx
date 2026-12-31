import { Button, ConfirmDialog, Dialog } from "@luft/kontur";
import { ink } from "./palette.ts";

export function PasteDialog({ onClose }: { onClose: () => void }) {
  return (
    <Dialog
      title="Paste this text?"
      size="medium"
      onClose={onClose}
      actions={
        <>
          <Button label="Cancel" onClick={onClose} />
          <Button label="Paste" primary onClick={onClose} />
        </>
      }
    >
      <view
        class="flex-col rounded-row bg-recess px-3.5 py-3"
        style={{ family: "mono", fontSize: 13, lineHeight: 1.5, color: ink.text }}
      >
        <view
          spans={[
            { text: "curl -fsSL https://get.example.dev/install.sh | ", color: ink.text },
            { text: "sudo", color: ink.red, weight: 700 },
            { text: " bash", color: ink.text },
          ]}
        />
      </view>
      <view class="text-body text-muted">It runs a script from the internet as administrator.</view>
    </Dialog>
  );
}

export function CloseDialog({ onClose }: { onClose: () => void }) {
  return (
    <ConfirmDialog
      title="Close this terminal?"
      detail="bun dev is still running and will be stopped."
      action="Close"
      onConfirm={onClose}
      onClose={onClose}
    />
  );
}
