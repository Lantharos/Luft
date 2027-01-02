import { createSignal } from "@lantharos/adler";
import { Button, createNewPassword, Dialog, openDialog, t } from "@lantharos/kontur";
import { createTask } from "../../../shared/bridge";
import { field } from "../../../shared/form";
import type { PasswordOutcome, User } from "../types";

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
    const password = createNewPassword({
      label: t("settings-users-password-new"),
      confirm: t("settings-users-password-confirm"),
      mismatch: t("settings-users-password-mismatch"),
      names,
    });
    const ready = () => (!hasPassword || !!old.raw()) && password.ready();
    const save = () => {
      if (!ready() || busy()) return;
      fail("");
      start<PasswordOutcome>(
        "password",
        { current: hasPassword ? old.raw() : null, password: password.value() },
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
        {password.fields(save, !hasPassword)}
        {() => error() && <view class="text-body text-danger">{error()}</view>}
      </Dialog>
    );
  });
