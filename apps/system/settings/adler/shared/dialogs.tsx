import { createSignal, type Accessor, type Child } from "@lantharos/adler";
import { Button, ConfirmDialog, Dialog, openDialog, PromptDialog, t, Toast, type ToastMessage } from "@luft/kontur";
import { createTask } from "./bridge";

const [notice, notify] = createSignal<ToastMessage | null>(null);
export { notify };

/** Where a page says that something worked. */
export const Notices = () => <Toast current={notice} dismiss={() => notify(null)} />;

export function message(title: string, text: Child) {
  openDialog((close) => (
    <Dialog title={title} onClose={close} actions={<Button label={t("ui-dialog-done")} primary onClick={close} />}>
      <view class="text-body text-muted">{text}</view>
    </Dialog>
  ));
}

interface Question {
  title: string;
  detail?: string;
  action: string;
  destructive?: boolean;
  op: string;
  data?: unknown;
  done?: () => void;
}

/** Asks first, then runs `op` and stays open until it has worked. */
export function confirm({ op, data, done, ...question }: Question) {
  openDialog((close) => {
    const { busy, start } = createTask();
    return (
      <ConfirmDialog
        {...question}
        busy={busy}
        onClose={close}
        onConfirm={() =>
          start(op, data, () => {
            close();
            done?.();
          })
        }
      />
    );
  });
}

export function edit(title: string, value: string, save: (value: string) => void, valid?: (value: string) => boolean) {
  openDialog((close) => (
    <PromptDialog title={title} value={value} action={t("settings-users-save")} valid={valid} onSubmit={save} onClose={close} />
  ));
}

interface ActionProps<T> {
  label: string;
  op: string;
  data?: () => unknown;
  done?: (value: T) => void;
  disabled?: Accessor<boolean>;
  primary?: boolean;
  destructive?: boolean;
}

/** A button that spins while the system does what it asks. */
export function Action<T>({ op, data, done, ...button }: ActionProps<T>) {
  const { busy, start } = createTask();
  return <Button {...button} busy={busy} onClick={() => start<T>(op, data?.(), done)} />;
}
