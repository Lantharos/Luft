import { createSignal, createEffect, feed, untrack } from "@lantharos/adler";
import { Button, Dialog, IconButton, Switch, t, Spinner } from "@luft/porcelain";
import type { FoundSecurityKey, FoundSmartCard, SignInWay, SignInMethods, SignInChange } from "../../src/lib/bindings";

import { Group, heading, row } from "../controls";
import { computer, dialog, navigation, setDialog } from "../sections/shared";
import { Action, field, message, run, close, loading } from "../connections/common";

export const allowed = (way: SignInWay) => feed<SignInWay[] | null>("settings.signin.ways")()?.includes(way) ?? true;

function changed(result: SignInChange) {
  if (result.outcome === "refused")
    return message(
      t("settings-change-failed"),
      t("ui-sign-in-" + (result.refusal === "already-enrolled" ? "already-added" : result.refusal)),
    );
  close();
}

function remove(key: boolean, id: string, name: string) {
  const title = t(key ? "settings-users-keys-remove-key-title" : "settings-users-keys-remove-card-title");
  setDialog(() => () => (
    <Dialog
      title={title}
      onClose={close}
      actions={
        <Action<SignInChange>
          primary
          destructive
          label={t("settings-users-remove")}
          op={key ? "removeKey" : "removeCard"}
          data={() => id}
          done={changed}
        />
      }
    >
      <view class="text-muted truncate">{name}</view>
    </Dialog>
  ));
}

function add(key: boolean) {
  const title = t(key ? "ui-security-key-add-title" : "settings-users-keys-add-card");
  setDialog(() => () => {
    const pin = field("ui-sign-in-pin", "", true);
    const confirmation = field("ui-security-key-pin-confirm", "", true);
    const [device, setDevice] = createSignal<FoundSecurityKey | FoundSmartCard | null>(null);
    const [busy, setBusy] = createSignal(false);
    const [status, setStatus] = createSignal("");
    const event = feed<{ step: number }>("settings.key.touch");
    let last = untrack(event);
    createEffect(() => {
      const next = event();
      if (!next || last === next) return;
      last = next;
      setStatus(t(next.step === 2 ? "ui-security-key-touch-again" : "ui-security-key-touch"));
    });
    function find() {
      setDevice(null);
      run<FoundSecurityKey | FoundSmartCard>(key ? "findKey" : "findCard", undefined, setDevice);
    }
    find();
    const choose = () => {
      const d = device();
      return d && "hasPin" in d && !d.hasPin && !d.checksFingerprints;
    };
    const biometric = () => {
      const d = device();
      return d && "hasPin" in d && !d.hasPin && d.checksFingerprints;
    };
    const ready = () =>
      !!device()?.found &&
      (biometric() || (pin.get().length >= (key ? 4 : 1) && (!choose() || pin.get() === confirmation.get())));
    function submit() {
      if (!ready() || busy()) return;
      setBusy(true);
      setStatus(t(key ? "ui-security-key-waiting" : "settings-accounts-sign-in"));
      const owner = dialog();
      run<SignInChange>(
        key ? "addKey" : "addCard",
        pin.get(),
        (result) => {
          if (dialog() !== owner) return;
          if (result.outcome === "refused") return changed(result);
          message(title, t(key ? "ui-security-key-added" : "settings-users-keys-card-added"));
        },
        () => setBusy(false),
      );
      pin.set("");
      confirmation.set("");
    }
    return (
      <Dialog
        title={title}
        onClose={close}
        actions={() =>
          device()?.found ? (
            <Button
              primary
              busy={busy}
              disabled={() => !ready() && !busy()}
              label={t("ui-sign-in-add")}
              onClick={submit}
            />
          ) : (
            device() && <Button primary label={t("settings-users-try-again")} onClick={find} />
          )
        }
      >
        {() => {
          const d = device();
          if (!d) return loading();
          if (!d.found) return <view>{t(key ? "ui-security-key-plug-in" : "settings-users-keys-insert-card")}</view>;
          if (busy())
            return (
              <view class="items-center gap-3">
                <Spinner />
                <view>{status}</view>
              </view>
            );
          const hint = !key
            ? "settings-users-keys-card-pin"
            : choose()
              ? "ui-security-key-choose-pin"
              : biometric()
                ? "ui-security-key-ready"
                : "ui-security-key-enter-pin";
          return (
            <>
              {"name" in d && d.name && <view class="font-medium truncate">{d.name}</view>}
              <view>{t(hint)}</view>
              {!biometric() && pin.render()}
              {choose() && confirmation.render()}
              {() =>
                choose() &&
                confirmation.get().length >= pin.get().length &&
                confirmation.get() !== pin.get() && <view>{t("ui-security-key-pin-mismatch")}</view>
              }
            </>
          );
        }}
      </Dialog>
    );
  });
}

export function AddKeys() {
  const methods = feed<SignInMethods | null>("settings.signin");
  return () =>
    methods() && (
      <>
        {allowed("security-key") && navigation(t("ui-security-key-add-title"), "security-key", () => add(true))}
        {allowed("smart-card") && navigation(t("settings-users-keys-add-card"), "id-card", () => add(false))}
      </>
    );
}

export function Keys() {
  const methods = feed<SignInMethods | null>("settings.signin");
  const preview = computer().preview;
  return () => {
    const data = methods();
    if (!data || (!data.securityKeys.length && !data.smartCards.length)) return null;
    return (
      <>
        {heading("settings-users-keys")}
        <Group>
          {data.securityKeys.map((key) => {
            const name = key.name || t("settings-users-keys-key");
            return (
              <>
                {row(
                  name,
                  !preview && (
                    <IconButton
                      label={t("settings-users-keys-remove-key")}
                      icon="trash"
                      onClick={() => remove(true, key.id, name)}
                    />
                  ),
                )}
                {key.standing === "counts" ? (
                  !preview &&
                  row(
                    t("settings-users-keys-lock"),
                    <Switch
                      checked={key.lockOnRemoval}
                      label={t("settings-users-keys-lock")}
                      onChange={(lock) => run<SignInChange>("lock", { id: key.id, lock }, changed)}
                    />,
                  )
                ) : (
                  <view class="items-center gap-3">
                    <view class="grow min-w-0 text-sm text-muted">
                      {t("settings-users-keys-standing-" + key.standing)}
                    </view>
                    {key.standing === "add-again" && allowed("security-key") && !preview && (
                      <Button label={t("settings-users-keys-add-again")} onClick={() => add(true)} />
                    )}
                  </view>
                )}
              </>
            );
          })}
          {data.smartCards.map((card) => {
            const name = card.name || t("settings-users-keys-card");
            return row(
              name,
              !preview && (
                <IconButton
                  icon="trash"
                  label={t("settings-users-keys-remove-card")}
                  onClick={() => remove(false, card.id, name)}
                />
              ),
            );
          })}
        </Group>
      </>
    );
  };
}
