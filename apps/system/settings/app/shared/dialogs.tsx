import { createTask, type Accessor, type Child } from "@lantharos/adler";
import { Button, closeDialogs, ConfirmDialog, openDialog, Problem, PromptDialog, t } from "@lantharos/kontur";

interface Question {
  title: string;
  detail?: string;
  /** The answer that goes ahead. */
  confirm: string;
  destructive?: boolean;
  onConfirm: () => Promise<unknown>;
}

/** Asks first, and stays open until it has worked. */
export const confirm = (question: Question) => openDialog((close) => <ConfirmDialog {...question} onClose={close} />);

export function edit(
  title: string,
  value: string,
  save: (value: string) => void | Promise<unknown>,
  valid?: (value: string) => boolean,
) {
  openDialog((close) => (
    <PromptDialog
      title={title}
      value={value}
      confirm={t("settings-users-save")}
      valid={valid}
      onConfirm={save}
      onClose={close}
    />
  ));
}

/** Shows the next step of something in place of the one before it. */
export function step(content: () => Child) {
  closeDialogs();
  openDialog(content);
}

/** What a step does. Its dialog can’t be closed meanwhile, and says why it didn’t work. */
export function createJob<Values extends unknown[]>(work: (...values: Values) => Promise<unknown>) {
  const { run, busy, error } = createTask(work);
  return {
    busy,
    run: (...values: Values) => void run(...values),
    finish: () => {
      if (!busy()) closeDialogs();
    },
    problem: <Problem text={() => error()?.message} />,
  };
}

interface ActionProps {
  label: string;
  onClick: () => Promise<unknown>;
  disabled?: Accessor<boolean>;
  primary?: boolean;
  destructive?: boolean;
}

/** A button that spins while the system does what it asks. */
export function Action({ onClick, ...button }: ActionProps) {
  const { busy, run } = createTask(onClick);
  return <Button {...button} busy={busy} onClick={() => void run()} />;
}
