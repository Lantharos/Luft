import { createEffect, createMemo } from "@lantharos/adler";
import { closeDialogs, Empty, Loading, NavTile, Sections, Spread, t } from "@lantharos/kontur";
import { run } from "../../../shared/bridge";
import { SystemTile } from "../../../shared/controls";
import { Action } from "../../../shared/dialogs";
import { computer } from "../../../shared/system";
import type { Access, Keyring } from "../types";
import { showAccess } from "./access";
import { Safe } from "./safe";
import { SshKeys } from "./ssh";
import { keyring, text } from "./state";

const openAccess = () =>
  run<Access | null>("access", undefined, (data) => {
    if (data && keyring()?.locked === false) showAccess(data);
  });

const isSealed = ({ chip, tpmSealed }: Keyring) => chip === "ready" && tpmSealed;

function options(current: Keyring) {
  const { chip, lockWithScreen, fingerprintUnlock, pin } = current;
  const sealed = isSealed(current);
  return [
    chip === "ready" && !sealed && (
      <NavTile
        icon="microchip"
        label={text("seal-title")}
        detail={text("seal-description")}
        trailing={<Action label={text("seal")} op="reseal" />}
      />
    ),
    fingerprintUnlock && <NavTile icon="fingerprint" label={text("fingerprint-on")} />,
    <SystemTile icon="lock" label={text("lock-with-screen")} checked={lockWithScreen} op="screen" />,
    sealed && (fingerprintUnlock || pin) && (
      <SystemTile icon="key-round" label={text("pin")} detail={text("pin-description")} checked={pin} op="setPin" />
    ),
    <NavTile icon="layout-grid" label={text("apps")} onClick={openAccess} />,
  ];
}

function Vault() {
  const locked = createMemo(() => !!keyring()?.locked);
  return (
    <view class="grow flex-col items-start justify-center gap-4 px-4 py-3">
      <Safe locked={locked} />
      <view class="w-full flex-col gap-0.5">
        <view class="text-page font-semibold">
          {() => (locked() ? text("locked") : text("contents", { count: keyring()?.itemCount ?? 0 }))}
        </view>
        <view class="text-body text-muted">
          {() => {
            const current = keyring();
            return current && text(isSealed(current) ? "protected-chip" : "protected");
          }}
        </view>
      </view>
      {() => <Action primary={locked()} op={locked() ? "unlock" : "lock"} label={text(locked() ? "unlock" : "lock")} />}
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
    if (running() === undefined) return <Loading label={text("title")} />;
    if (!running()) return <Empty icon="key-round" title={text("not-running")} />;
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
