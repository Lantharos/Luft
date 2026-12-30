import { createEffect } from "@lantharos/adler";
import { closeDialogs, Empty, Loading, NavTile, Sections, Spread, t } from "@luft/kontur";
import { run } from "../../shared/bridge";
import { SystemTile } from "../../shared/controls";
import { Action } from "../../shared/dialogs";
import { computer } from "../../shared/system";
import type { Access, Keyring } from "../../shared/types";
import { showAccess } from "./access";
import { Safe } from "./safe";
import { SshKeys } from "./ssh";
import { keyring, text } from "./state";

const openAccess = () =>
  run<Access | null>("access", undefined, (data) => {
    if (data && keyring()?.locked === false) showAccess(data);
  });

function options({ chip, lockWithScreen, fingerprintUnlock, pin }: Keyring, sealed: boolean) {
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

export function KeyringPage() {
  createEffect(() => {
    if (keyring()?.locked) closeDialogs();
  });
  return () => {
    const current = keyring();
    if (computer().preview) return <Empty icon="key-round" title={t("settings-unavailable")} />;
    if (current === undefined) return <Loading label={text("title")} />;
    if (!current) return <Empty icon="key-round" title={text("not-running")} />;
    const { locked, chip, tpmSealed, itemCount, ssh } = current;
    const sealed = chip === "ready" && tpmSealed;
    const contents = (
      <view class="grow flex-col items-center justify-center gap-4 p-5 rounded-group bg-raised">
        <Safe locked={() => locked} />
        <view class="flex-col items-center gap-0.5">
          <view class="text-title font-semibold text-center">
            {locked ? text("locked") : text("contents", { count: itemCount })}
          </view>
          <view class="text-body text-muted text-center">{text(sealed ? "protected-chip" : "protected")}</view>
        </view>
        <Action primary={locked} op={locked ? "unlock" : "lock"} label={text(locked ? "unlock" : "lock")} />
      </view>
    );
    return (
      <Sections>
        {locked ? contents : <Spread>{[contents, ...options(current, sealed)]}</Spread>}
        {!locked && ssh && <SshKeys ssh={ssh} />}
      </Sections>
    );
  };
}
