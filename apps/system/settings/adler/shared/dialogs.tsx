import type { Accessor } from "@lantharos/adler";
import { Button, ConfirmDialog, openDialog, PromptDialog, t } from "@lantharos/kontur";
import { createTask } from "./bridge";

interface Question {
  title: string;
  detail?: string;
  /** The answer that goes ahead. */
  confirm: string;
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
    <PromptDialog title={title} value={value} confirm={t("settings-users-save")} valid={valid} onConfirm={save} onClose={close} />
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
