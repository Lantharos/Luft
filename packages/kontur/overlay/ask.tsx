import { createSignal, type Accessor } from "@lantharos/adler";
import { Button } from "../controls/button.tsx";
import { TextField } from "../input/field.tsx";
import type { Flag } from "../theme/flag.ts";
import { t } from "../theme/locale.ts";
import { Dialog } from "./dialog.tsx";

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
  onConfirm: () => void;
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
            busy={busy}
            disabled={disabled}
            onClick={onConfirm}
          />
        </>
      }
    >
      {detail && <view class="text-body text-muted">{detail}</view>}
      {() => problem?.() && <view class="text-body text-danger">{problem()}</view>}
    </Dialog>
  );
}

interface PromptProps {
  title: string;
  value: string;
  action: string;
  placeholder?: string;
  valid?: (value: string) => boolean;
  onSubmit: (value: string) => void;
  onClose: () => void;
}

/** Asks for one line of text, without the spaces around it. */
export function PromptDialog({ title, value, action, placeholder, valid = Boolean, onSubmit, onClose }: PromptProps) {
  const [text, write] = createSignal(value);
  const ready = () => valid(text().trim());
  const submit = () => {
    if (!ready()) return;
    onSubmit(text().trim());
    onClose();
  };
  return (
    <Dialog
      title={title}
      onClose={onClose}
      actions={
        <>
          <Button label={t("ui-dialog-cancel")} onClick={onClose} />
          <Button label={action} primary disabled={() => !ready()} onClick={submit} />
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
    </Dialog>
  );
}
