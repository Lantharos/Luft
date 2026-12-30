import { createSignal } from "@lantharos/adler";
import { PASSWORD_MINIMUM, passwordLevel } from "@luft/ui/strength";
import { colors } from "../theme/colors.ts";
import { t } from "../theme/locale.ts";
import { Labelled } from "./labelled.tsx";
import { PasswordField } from "./password.tsx";

const levels = ["minimum", "weak", "fair", "strong"];

function Strength({ level }: { level: () => number }) {
  return (
    <view class="flex-col gap-1.5 px-4">
      <view class="gap-1">
        {levels.slice(1).map((_, i) => (
          <view
            class="h-1 grow rounded-full"
            style={() => ({ background: i < level() ? colors.accent : colors.selected, settle: "smooth" })}
          />
        ))}
      </view>
      <view class="text-caption text-muted">
        {() => t("ui-password-strength-" + levels[level()], { count: PASSWORD_MINIMUM })}
      </view>
    </view>
  );
}

interface NewPasswordOptions {
  label: string;
  confirm: string;
  mismatch: string;
  /** What would be easy to guess, such as the person’s own name. */
  names?: string[];
}

/** A password to choose, typed twice, and how hard it is to guess. */
export function createNewPassword({ label, confirm, mismatch, names = [] }: NewPasswordOptions) {
  const [value, write] = createSignal("");
  const [again, repeat] = createSignal("");
  return {
    value,
    ready: () => value().length >= PASSWORD_MINIMUM && value() === again(),
    fields: (onSubmit: () => void, autoFocus?: boolean) => (
      <>
        <Labelled label={label}>
          <PasswordField
            label={label}
            placeholder=""
            value={value}
            onChange={write}
            onSubmit={onSubmit}
            autoFocus={autoFocus}
          />
          <Strength level={() => passwordLevel(value(), names)} />
        </Labelled>
        <Labelled
          label={confirm}
          problem={() => !!again() && again().length >= value().length && again() !== value() && mismatch}
        >
          <PasswordField label={confirm} placeholder="" value={again} onChange={repeat} onSubmit={onSubmit} />
        </Labelled>
      </>
    ),
  };
}
