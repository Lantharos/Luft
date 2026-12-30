import { createSignal } from "@lantharos/adler";
import { Button, colors, Dialog, openDialog, t } from "@luft/kontur";
import { PASSWORD_MINIMUM, passwordLevel } from "@luft/ui/strength";
import { createTask } from "../../shared/bridge";
import { field } from "../../shared/form";
import type { PasswordOutcome, User } from "../../shared/types";

const levels = ["minimum", "weak", "fair", "strong"];

function Strength({ level }: { level: number }) {
  return (
    <view class="flex-col gap-2">
      <view class="gap-1">
        {levels.slice(1).map((_, i) => (
          <view class="h-1 grow rounded-full" style={{ background: i < level ? colors.accent : colors.selected }} />
        ))}
      </view>
      <view class="text-caption text-muted">
        {t("ui-password-strength-" + levels[level], { count: PASSWORD_MINIMUM })}
      </view>
    </view>
  );
}

function explain(result: Exclude<PasswordOutcome, "changed">) {
  if (result === "wrongPassword") return t("settings-users-password-wrong");
  if (result.wait !== undefined) return t("settings-users-password-wait", { seconds: result.wait });
  return t("settings-users-password-" + result.tooWeak);
}

export const passwordTitle = ({ hasPassword }: User) =>
  t(hasPassword ? "settings-users-password-change-title" : "settings-users-password-set-title");

export const changePassword = (user: User) =>
  openDialog((close) => {
    const { hasPassword, userName, realName } = user;
    const names = [userName, ...realName.split(/\s+/)];
    const { busy, start } = createTask();
    const [error, fail] = createSignal("");
    const old = field("settings-users-password-current", "", { secret: true });
    const password = field("settings-users-password-new", "", { secret: true });
    const again = field("settings-users-password-confirm", "", {
      secret: true,
      check: () =>
        again.raw().length >= password.raw().length &&
        again.raw() !== password.raw() &&
        "settings-users-password-mismatch",
    });
    const ready = () =>
      (!hasPassword || !!old.raw()) && password.raw().length >= PASSWORD_MINIMUM && password.raw() === again.raw();
    const save = () => {
      if (!ready() || busy()) return;
      fail("");
      start<PasswordOutcome>(
        "password",
        { current: hasPassword ? old.raw() : null, password: password.raw() },
        (result) => (result === "changed" ? close() : fail(explain(result))),
        fail,
      );
    };
    return (
      <Dialog
        title={passwordTitle(user)}
        onClose={close}
        actions={
          <Button label={t("settings-users-save")} busy={busy} primary disabled={() => !ready()} onClick={save} />
        }
      >
        {hasPassword && old.render(save, true)}
        {password.render(save, !hasPassword)}
        {() => password.raw() && <Strength level={passwordLevel(password.raw(), names)} />}
        {again.render(save)}
        {() => error() && <view class="text-body text-danger">{error()}</view>}
      </Dialog>
    );
  });
