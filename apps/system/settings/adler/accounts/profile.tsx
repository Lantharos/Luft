import { createSignal, feed, forgetImage } from "@lantharos/adler";
import { Button, Dialog, colors, t } from "@luft/porcelain";
import { PASSWORD_MINIMUM, passwordLevel } from "../../../../../packages/web/ui/src/security/strength/level";
import type { PasswordOutcome, Users, User } from "../../src/lib/bindings";
import { computer, dialog, jump, setDialog } from "../sections/shared";
import { Action, close, field, run } from "../connections/common";
import { heading, row } from "../controls";

const label = (user: User) =>
  t(user.hasPassword ? "settings-users-password-change-title" : "settings-users-password-set-title");

function changePassword(user: User) {
  const old = field("settings-users-password-current", "", true),
    password = field("settings-users-password-new", "", true),
    confirmation = field("settings-users-password-confirm", "", true);
  const [busy, setBusy] = createSignal(false),
    [error, setError] = createSignal("");
  const names = [user.userName, ...user.realName.split(/\s+/)];
  const match = () => password.get() === confirmation.get();
  const disabled = () => (user.hasPassword && !old.get()) || password.get().length < PASSWORD_MINIMUM || !match();
  function save() {
    const owner = dialog();
    setBusy(true);
    setError("");
    run<PasswordOutcome>(
      "password",
      { current: user.hasPassword ? old.get() : null, password: password.get() },
      (result) => {
        if (dialog() !== owner) return;
        if (result === "changed") return close();
        if (result === "wrongPassword") return setError(t("settings-users-password-wrong"));
        if (result.wait !== undefined) return setError(t("settings-users-password-wait", { seconds: result.wait }));
        setError(t("settings-users-password-" + result.tooWeak));
      },
      () => setBusy(false),
      setError,
    );
  }
  setDialog(() => () => (
    <Dialog
      title={label(user)}
      onClose={close}
      actions={<Button label={t("settings-users-save")} busy={busy} primary disabled={disabled} onClick={save} />}
    >
      {user.hasPassword && old.render()}
      {password.render()}
      {() => {
        if (!password.get()) return;
        const level = passwordLevel(password.get(), names);
        return (
          <view class="flex-col gap-2">
            <view class="gap-1">
              {[1, 2, 3].map((n) => (
                <view class="h-1 grow rounded-full" style={{ background: n <= level ? colors.accent : colors.selected }} />
              ))}
            </view>
            <view class="text-sm text-muted">
              {t("ui-password-strength-" + ["minimum", "weak", "fair", "strong"][level], { count: PASSWORD_MINIMUM })}
            </view>
          </view>
        );
      }}
      {confirmation.render()}
      {() =>
        error() ? (
          <view class="text-sm text-muted">{error()}</view>
        ) : (
          confirmation.get().length >= password.get().length &&
          !match() && <view class="text-sm text-muted">{t("settings-users-password-mismatch")}</view>
        )
      }
    </Dialog>
  ));
}

export function People() {
  const data = feed<Users | null>("settings.users");
  return () => {
    const users = data();
    if (!users || computer().preview) return;
    const { me, others } = users;
    return (
      <>
        {row(
          t("settings-users-picture"),
          <view class="items-center gap-3">
            {me.picture && <image class="size-10 rounded-full" src={me.picture} fit="cover" />}
            <Action
              op="picture"
              label={t("settings-users-picture-edit")}
              done={() => {
                if (me.picture) forgetImage(me.picture);
              }}
            />
          </view>,
        )}
        {jump(label(me), () => changePassword(me))}
        {others.length > 0 && (
          <>
            {heading("settings-users-others")}
            {others.map((person) =>
              row(
                person.realName || person.userName,
                <view class="text-muted text-sm">
                  {t(person.administrator ? "settings-users-administrator" : "settings-users-standard")}
                </view>,
              ),
            )}
          </>
        )}
      </>
    );
  };
}
