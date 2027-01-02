import { createSignal } from "@lantharos/adler";
import { FieldRow, Labelled, PasswordField, SwitchRow, TextField } from "@lantharos/kontur";

interface Extras {
  secret?: boolean;
  /** Says what’s wrong with this text, if anything is. */
  check?: (value: string) => string | false;
  placeholder?: string;
}

/** Text a form collects, shown beside its name in a group or below it in a dialog. */
export function field(label: string, initial = "", { secret, check, placeholder = "" }: Extras = {}) {
  const [get, set] = createSignal(initial);
  const problem = () => get() !== "" && check?.(get().trim());
  const props = { label, value: get, onChange: set, placeholder };
  const Field = secret ? PasswordField : TextField;
  return {
    get: () => get().trim(),
    raw: get,
    set,
    valid: () => !problem(),
    row: () => <FieldRow {...props} secret={secret} problem={problem} />,
    render: (submit?: () => void, autoFocus?: boolean) => (
      <Labelled label={label} problem={problem}>
        <Field {...props} onSubmit={submit} autoFocus={autoFocus} />
      </Labelled>
    ),
  };
}

export function choice(label: string, initial: boolean) {
  const [get, set] = createSignal(initial);
  return { get, row: () => <SwitchRow label={label} checked={get} onChange={set} /> };
}

/** Splits what people type between commas or spaces. */
export const list = (text: string) =>
  text
    .trim()
    .split(/[,\s]+/)
    .filter(Boolean);
