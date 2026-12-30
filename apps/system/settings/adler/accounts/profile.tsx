import { createSignal, feed, forgetImage } from "@lantharos/adler";
import { Button, Dialog, Icon, Spinner, colors, t } from "@luft/porcelain";
import { PASSWORD_MINIMUM, passwordLevel } from "../../../../../packages/web/ui/src/security/strength/level";
import type { PasswordOutcome, Users, User } from "../../src/lib/bindings";
import { computer, dialog, setDialog } from "../sections/shared";
import { close, field, run } from "../connections/common";
import { policy } from "../visibility";
import { administration } from "../system/homes";
import { security } from "../system/encryption";
import { EditableName } from "./name";
import { Group, heading } from "../controls";

const label = (user: User) =>
  t(user.hasPassword ? "settings-users-password-change-title" : "settings-users-password-set-title");

function accountType({ userName, administrator }: User) {
  const rules = policy()!;
  if (rules.kiosk === userName) return t("settings-users-kiosk");
  if (rules.oneAppAccounts.includes(userName)) return t("settings-users-one-app");
  return t(administrator ? "settings-users-administrator" : "settings-users-standard");
}

export function changePassword(user: User) {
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
                <view
                  class="h-1 grow rounded-full"
                  style={{ background: n <= level ? colors.accent : colors.selected }}
                />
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
  const [saving, setSaving] = createSignal(false);
  const [error, setError] = createSignal("");
  const [busy, setBusy] = createSignal(false);
  const { preview, user, login } = computer();
  return () => {
    const users = data();
    const me = users?.me;
    const display = () => me?.realName || me?.userName || user;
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
      <view class="items-center gap-5 flex-wrap py-3 mb-3">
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
        <view class="grow w-0 min-w-[178px] flex-col gap-1">
          <EditableName
            name={display}
            label={t("settings-users-name")}
            edit={t("settings-users-name-title")}
            busy={saving}
            clear={() => setError("")}
            save={
              preview
                ? undefined
                : (value, done) => {
                    setError("");
                    setSaving(true);
                    run("displayName", value, done, () => setSaving(false), setError);
                  }
            }
          />
          {() => error() && <view class="text-sm text-muted">{error}</view>}
          <view class="text-sm text-muted truncate">{me ? me.userName + " · " + accountType(me) : login}</view>
        </view>
      </view>
    );
  };
}

export function Others({ manage }: { manage: boolean }) {
  const data = feed<Users | null>("settings.users");
  return () => {
    const users = data();
    if (!users || computer().preview) return;
    const { me, others } = users;
    const state = manage && me.administrator ? security() : undefined;
    const disk = state?.trust?.disk;
    const admin = state && disk?.privateHomes && disk.encrypted ? administration(disk, state.needsRecovery) : undefined;
    const rows = others.length || admin?.kept.length;
    if (!rows && !admin?.add) return;
    return (
      <>
        {heading("settings-users-others", admin?.add)}
        {!!rows && (
          <Group>
            {others.map((person) => (
              <view class="items-center gap-3 py-2">
                {person.picture ? (
                  <image src={person.picture} fit="cover" class="size-8 rounded-full" />
                ) : (
                  <view class="size-8 rounded-full items-center justify-center bg-selected">
                    <Icon name="user" size={16} />
                  </view>
                )}
                <view class="grow min-w-0 flex-col">
                  <view class="text-sm truncate">{person.realName || person.userName}</view>
                  <view class="text-[13px] text-muted truncate">{accountType(person)}</view>
                </view>
                {admin?.controls(person.userName)}
              </view>
            ))}
            {admin?.kept}
          </Group>
        )}
      </>
    );
  };
}
