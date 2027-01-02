import { createEffect, createMemo } from "@lantharos/adler";
import { closeDialogs, Empty, Loading, NavTile, Sections, Spread, t } from "@lantharos/kontur";
import {
  computer,
  keyring,
  lockKeyring,
  lockKeyringWithScreen,
  readKeyringAccess,
  resealKeyring,
  setKeyringPin,
  unlockKeyring,
  type Keyring,
} from "../../../commands";
import { SystemTile } from "../../../shared/controls";
import { Action } from "../../../shared/dialogs";
import { showAccess } from "./access";
import { Safe } from "./safe";
import { SshKeys } from "./ssh";

async function openAccess() {
  const access = await readKeyringAccess();
  if (access && keyring()?.locked === false) showAccess(access);
}

const isSealed = ({ chip, tpmSealed }: Keyring) => chip === "ready" && tpmSealed;

function options(current: Keyring) {
  const { chip, lockWithScreen, fingerprintUnlock, pin } = current;
  const sealed = isSealed(current);
  return [
    chip === "ready" && !sealed && (
      <NavTile
        icon="microchip"
        label={t("settings-passwords-seal-title")}
        detail={t("settings-passwords-seal-description")}
        trailing={<Action label={t("settings-passwords-seal")} onClick={resealKeyring} />}
      />
    ),
    fingerprintUnlock && <NavTile icon="fingerprint" label={t("settings-passwords-fingerprint-on")} />,
    <SystemTile
      icon="lock"
      label={t("settings-passwords-lock-with-screen")}
      checked={lockWithScreen}
      change={lockKeyringWithScreen}
    />,
    sealed && (fingerprintUnlock || pin) && (
      <SystemTile
        icon="key-round"
        label={t("settings-passwords-pin")}
        detail={t("settings-passwords-pin-description")}
        checked={pin}
        change={setKeyringPin}
      />
    ),
    <NavTile icon="layout-grid" label={t("settings-passwords-apps")} onClick={() => void openAccess()} />,
  ];
}

function Vault() {
  const locked = createMemo(() => !!keyring()?.locked);
  return (
    <view class="grow flex-col items-start justify-center gap-4 px-4 py-3">
      <Safe locked={locked} />
      <view class="w-full flex-col gap-0.5">
        <view class="text-page font-semibold">
          {() =>
            locked()
              ? t("settings-passwords-locked")
              : t("settings-passwords-contents", { count: keyring()?.itemCount ?? 0 })
          }
        </view>
        <view class="text-body text-muted">
          {() => {
            const current = keyring();
            return (
              current && t(isSealed(current) ? "settings-passwords-protected-chip" : "settings-passwords-protected")
            );
          }}
        </view>
      </view>
      {() =>
        locked() ? (
          <Action primary label={t("settings-passwords-unlock")} onClick={unlockKeyring} />
        ) : (
          <Action label={t("settings-passwords-lock")} onClick={lockKeyring} />
        )
      }
    </view>
  );
}

export function KeyringPage() {
  createEffect(() => {
    if (keyring()?.locked) closeDialogs();
  });
  const running = createMemo(() => (keyring() === undefined ? undefined : !!keyring()));
  return () => {
    if (computer().preview) return <Empty icon="key-round" title={t("settings-unavailable")} />;
    if (running() === undefined) return <Loading label={t("settings-passwords-title")} />;
    if (!running()) return <Empty icon="key-round" title={t("settings-passwords-not-running")} />;
    return (
      <Sections>
        <Spread>
          {[
            <Vault />,
            () => {
              const current = keyring();
              return current && !current.locked && options(current);
            },
          ]}
        </Spread>
        {() => {
          const current = keyring();
          return current && !current.locked && current.ssh && <SshKeys ssh={current.ssh} />;
        }}
      </Sections>
    );
  };
}
