import { createSignal } from "@lantharos/adler";
import { FieldRow, Labelled, PasswordField, SwitchRow, t, TextField } from "@lantharos/kontur";

export type Wrong = string | [id: string, values: Record<string, string>] | false;

interface Extras {
  secret?: boolean;
  /** The key of what’s wrong with this text, if anything is, and what that mentions. */
  check?: (value: string) => Wrong;
  placeholder?: string;
  /** What the name of the field mentions. */
  values?: Record<string, string>;
}

/** Text a form collects, shown beside its name in a group or below it in a dialog. */
export function field(id: string, initial = "", { secret, check, values, placeholder = "" }: Extras = {}) {
  const [get, set] = createSignal(initial);
  const problem = () => {
    const wrong = get() !== "" && check?.(get().trim());
    return wrong && (typeof wrong === "string" ? t(wrong) : t(...wrong));
  };
  const props = { label: t(id, values), value: get, onChange: set, placeholder };
  const Field = secret ? PasswordField : TextField;
  return {
    get: () => get().trim(),
    raw: get,
    set,
    valid: () => !problem(),
    row: () => <FieldRow {...props} secret={secret} problem={problem} />,
    render: (submit?: () => void, autoFocus?: boolean) => (
      <Labelled label={props.label} problem={problem}>
        <Field {...props} onSubmit={submit} autoFocus={autoFocus} />
      </Labelled>
    ),
  };
}

export function choice(id: string, initial: boolean) {
  const [get, set] = createSignal(initial);
  return { get, row: () => <SwitchRow label={t(id)} checked={get} onChange={set} /> };
}

/** Splits what people type between commas or spaces. */
export const list = (text: string) =>
  text
    .trim()
    .split(/[,\s]+/)
    .filter(Boolean);
