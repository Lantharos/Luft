import { createSignal } from "@lantharos/adler";
import { t } from "../theme/locale.ts";
import { TextField, type FieldProps } from "./field.tsx";
import { FieldButton } from "./fieldButton.tsx";

export interface PasswordProps extends Omit<FieldProps, "secret" | "trailing"> {
  /** Fetches a stored secret before it shows. */
  reveal?: (show: () => void) => void;
}

/** A secret with a button that shows it. */
export function PasswordField({ reveal, ...props }: PasswordProps) {
  const [shown, show] = createSignal(false);
  const press = () => {
    if (shown()) show(false);
    else if (reveal) reveal(() => show(true));
    else show(true);
  };
  return (
    <TextField
      {...props}
      secret={() => !shown()}
      trailing={() => (
        <FieldButton
          icon={shown() ? "eye-off" : "eye"}
          label={t(shown() ? "ui-password-hide" : "ui-password-show")}
          onClick={press}
        />
      )}
    />
  );
}
