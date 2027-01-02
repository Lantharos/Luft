import { createSignal } from "@lantharos/adler";
import { Labelled, PasswordField, t } from "@lantharos/kontur";

interface Options {
  label: string;
  confirm: string;
  shortest?: number;
}

/** A passphrase for a drive, typed twice. */
export function createPassphrase({ label, confirm, shortest = 1 }: Options) {
  const [value, write] = createSignal("");
  const [again, repeat] = createSignal("");
  const mismatch = () => again().length > 0 && again().length >= value().length && again() !== value();
  return {
    value,
    ready: () => value().length >= shortest && value() === again(),
    fields: (submit: () => void, autoFocus?: boolean) => (
      <>
        <Labelled label={label}>
          <PasswordField
            autoFocus={autoFocus}
            label={label}
            placeholder={shortest > 1 ? t("ui-passphrase-length", { min: shortest }) : ""}
            value={value}
            onChange={write}
            onSubmit={submit}
          />
        </Labelled>
        <Labelled label={confirm} problem={() => mismatch() && t("disks-passphrase-mismatch")}>
          <PasswordField label={confirm} placeholder="" value={again} onChange={repeat} onSubmit={submit} />
        </Labelled>
      </>
    ),
  };
}
