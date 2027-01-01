import { batch, createSignal, type Accessor } from "@lantharos/adler";
import { Button } from "../controls/button.tsx";
import { TextField } from "../input/field.tsx";
import { active, type Flag } from "../theme/flag.ts";
import { t } from "../theme/locale.ts";
import { Dialog } from "./dialog.tsx";

/** Waits for the work an answer started, and closes the dialog once it’s done. */
function createWork(onClose: () => void) {
  const [busy, work] = createSignal(false);
  const [problem, say] = createSignal("");
  const wait = (running: Promise<unknown>) => {
    batch(() => {
      work(true);
      say("");
    });
    running.then(onClose, (error: Error) =>
      batch(() => {
        work(false);
        say(error.message);
      }),
    );
  };
  return { busy, problem, wait };
}

interface ConfirmProps {
  /** The question. */
  title: string;
  /** What happens, when the question can’t say it. */
  detail?: string;
  /** The answer that goes ahead, such as Delete. */
  action: string;
  /** The answer that changes nothing. */
  cancel?: string;
  destructive?: boolean;
  busy?: Flag;
  disabled?: Flag;
  /** Why it didn’t work. */
  problem?: Accessor<string>;
  /** Work it returns keeps the dialog open until it’s done, closes it then, and shows why it didn’t work. */
  onConfirm: () => void | Promise<unknown>;
  onClose: () => void;
}

/** Asks before doing something that can’t be undone. */
export function ConfirmDialog(props: ConfirmProps) {
  const {
    title,
    detail,
    action,
    cancel = t("ui-dialog-cancel"),
    destructive = true,
    busy,
    disabled,
    problem,
    onConfirm,
    onClose,
  } = props;
  const work = createWork(onClose);
  const confirm = () => {
    const running = onConfirm();
    if (running) work.wait(running);
  };
  return (
    <Dialog
      title={title}
      onClose={onClose}
      actions={
        <>
          <Button label={cancel} onClick={onClose} />
          <Button
            label={action}
            primary
            destructive={destructive}
            busy={() => active(busy) || work.busy()}
            disabled={disabled}
            onClick={confirm}
          />
        </>
      }
    >
      {detail && <view class="text-body text-muted">{detail}</view>}
      {() => {
        const said = problem?.() || work.problem();
        return said && <view class="text-body text-danger">{said}</view>;
      }}
    </Dialog>
  );
}

interface PromptProps {
  title: string;
  value: string;
  action: string;
  placeholder?: string;
  valid?: (value: string) => boolean;
  /** Work it returns keeps the dialog open until it’s done, and shows why it didn’t work. */
  onSubmit: (value: string) => void | Promise<unknown>;
  onClose: () => void;
}

/** Asks for one line of text, without the spaces around it. */
export function PromptDialog({ title, value, action, placeholder, valid = Boolean, onSubmit, onClose }: PromptProps) {
  const [text, write] = createSignal(value);
  const { busy, problem, wait } = createWork(onClose);
  const ready = () => valid(text().trim());
  const submit = () => {
    if (!ready() || busy()) return;
    const running = onSubmit(text().trim());
    if (running) wait(running);
    else onClose();
  };
  return (
    <Dialog
      title={title}
      onClose={onClose}
      actions={
        <>
          <Button label={t("ui-dialog-cancel")} onClick={onClose} />
          <Button label={action} primary busy={busy} disabled={() => !ready()} onClick={submit} />
        </>
      }
    >
      <TextField
        autoFocus
        selectAll
        label={title}
        placeholder={placeholder}
        value={text}
        onChange={write}
        onSubmit={submit}
      />
      {() => problem() && <view class="text-body text-danger">{problem()}</view>}
    </Dialog>
  );
}
