import { createSignal } from "@lantharos/adler";
import { t } from "../theme/locale.ts";
import { TextField, type FieldProps } from "./field.tsx";
import { FieldButton } from "./fieldButton.tsx";

/** A secret with a button that shows it. */
export function PasswordField(props: Omit<FieldProps, "secret" | "trailing">) {
  const [shown, show] = createSignal(false);
  return (
    <TextField
      {...props}
      secret={() => !shown()}
      trailing={() => (
        <FieldButton
          icon={shown() ? "eye-off" : "eye"}
          label={t(shown() ? "ui-password-hide" : "ui-password-show")}
          onClick={() => show(!shown())}
        />
      )}
    />
  );
}
