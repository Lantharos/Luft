import { createSignal, feed, forgetImage, post } from "@lantharos/adler";
import { Button, Dialog, Icon, Spinner, colors, t } from "@luft/porcelain";
import { PASSWORD_MINIMUM, passwordLevel } from "../../../../../packages/web/ui/src/security/strength/level";
import type { PasswordOutcome, Users, User } from "../../src/lib/bindings";
import { computer, dialog, edit, setDialog } from "../sections/shared";
import { close, field, run } from "../connections/common";
import { policy } from "../visibility";
import { caption } from "../sections/dashboard";

const label = (user: User) =>
  t(user.hasPassword ? "settings-users-password-change-title" : "settings-users-password-set-title");

function accountType({ userName, administrator }: User) {
  const rules = policy()!;
  if (rules.kiosk === userName) return t("settings-users-kiosk");
  if (rules.oneAppAccounts.includes(userName)) return t("settings-users-one-app");
  return t(administrator ? "settings-users-administrator" : "settings-users-standard");
}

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
  const name = feed<string>("settings.name");
  const [busy, setBusy] = createSignal(false);
  const { preview, user, login } = computer();
  return () => {
    const users = data();
    const me = users?.me;
    const others = users?.others ?? [];
    const display = () => name() || me?.realName || user;
    const picture = () => {
      if (!me || busy()) return;
      setBusy(true);
      run(
        "picture",
        undefined,
        () => {
          if (me.picture) forgetImage(me.picture);
        },
        () => setBusy(false),
      );
    };
    const canEdit = me && !preview;
    return (
      <view class="gap-3 flex-wrap mb-3">
        <view class="w-0 items-center gap-5 p-[22px] rounded-[22px] bg-raised" style={{ minWidth: 320, grow: 2 }}>
          <view
            class="group relative size-[76px] shrink-0 rounded-full items-center justify-center bg-selected"
            accessibility={canEdit ? { role: "button", label: t("settings-users-picture-edit") } : undefined}
            onClick={canEdit ? picture : undefined}
          >
            {me?.picture ? (
              <image class="size-[76px] rounded-full" src={me.picture} fit="cover" />
            ) : (
              <view class="text-[30px] font-semibold">{() => display().trim().slice(0, 1).toLocaleUpperCase()}</view>
            )}
            {canEdit && (
              <>
                <view class="absolute inset-0 rounded-full items-center justify-center bg-black/50 text-white text-xs font-semibold opacity-0 group-hover:opacity-100">
                  {t("settings-users-picture-edit")}
                </view>
                <view
                  class="absolute bottom-0 right-0 size-6 rounded-full items-center justify-center bg-surface"
                  style={{ groupHover: { background: colors.selected } }}
                >
                  {() => (busy() ? <Spinner /> : <Icon name="camera" size={13} />)}
                </view>
              </>
            )}
          </view>
          <view class="grow min-w-0 flex-col gap-1">
            <view class="text-[24px] font-semibold truncate">{display}</view>
            <view class="text-sm text-muted truncate">
              {me
                ? me.userName + " · " + accountType(me)
                : login}
            </view>
            {!preview && (
              <view class="gap-2 mt-2 flex-wrap">
                <Button
                  label={t("settings-users-name-title-open")}
                  onClick={() => edit(t("settings-accounts-name"), display(), (value) => post("settings.name", value))}
                />
                {me && (
                  <Button
                    label={t(
                      me.hasPassword ? "settings-users-password-change-title-open" : "settings-users-password-set-title-open",
                    )}
                    onClick={() => changePassword(me)}
                  />
                )}
              </view>
            )}
          </view>
        </view>
        {!preview && others.length > 0 && (
          <view class="w-0 grow flex-col gap-3 p-4 bg-raised rounded-[20px]" style={{ minWidth: 185 }}>
            {caption("users", t("settings-users-others"))}
            {others.map((person) => (
              <view class="items-center gap-2">
                {person.picture ? (
                  <image src={person.picture} fit="cover" class="size-8 rounded-full" />
                ) : (
                  <view class="size-8 rounded-full items-center justify-center bg-selected">
                    <Icon name="user" size={16} />
                  </view>
                )}
                <view class="grow min-w-0 flex-col">
                  <view class="text-sm truncate">{person.realName || person.userName}</view>
                  <view class="text-[13px] text-muted truncate">
                    {accountType(person)}
                  </view>
                </view>
              </view>
            ))}
          </view>
        )}
      </view>
    );
  };
}
