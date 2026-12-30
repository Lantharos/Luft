import { createEffect } from "@lantharos/adler";
import { closeDialogs, Empty, Loading, NavTile, Sections, t, Tiles } from "@luft/kontur";
import { run } from "../../shared/bridge";
import { SystemTile } from "../../shared/controls";
import { Action } from "../../shared/dialogs";
import { Header } from "../../shared/header";
import { computer } from "../../shared/system";
import type { Access } from "../../shared/types";
import { showAccess } from "./access";
import { Safe } from "./safe";
import { SshKeys } from "./ssh";
import { keyring, text } from "./state";

const openAccess = () =>
  run<Access | null>("access", undefined, (data) => {
    if (data && keyring()?.locked === false) showAccess(data);
  });

export function KeyringPage() {
  createEffect(() => {
    if (keyring()?.locked) closeDialogs();
  });
  return () => {
    const current = keyring();
    if (computer().preview) return <Empty icon="key-round" title={t("settings-unavailable")} />;
    if (current === undefined) return <Loading label={text("title")} />;
    if (!current) return <Empty icon="key-round" title={text("not-running")} />;
    const { locked, chip, tpmSealed, itemCount, lockWithScreen, fingerprintUnlock, pin, ssh } = current;
    const sealed = chip === "ready" && tpmSealed;
    return (
      <Sections>
        <Header
          picture={<Safe locked={() => locked} />}
          title={locked ? text("locked") : text("contents", { count: itemCount })}
          detail={text(sealed ? "protected-chip" : "protected")}
          action={<Action primary={locked} op={locked ? "unlock" : "lock"} label={text(locked ? "unlock" : "lock")} />}
        />
        {!locked && (
          <Tiles fill>
            {chip === "ready" && !sealed && (
              <NavTile
                icon="microchip"
                label={text("seal-title")}
                detail={text("seal-description")}
                trailing={<Action label={text("seal")} op="reseal" />}
              />
            )}
            {fingerprintUnlock && <NavTile icon="fingerprint" label={text("fingerprint-on")} />}
            <SystemTile icon="lock" label={text("lock-with-screen")} checked={lockWithScreen} op="screen" />
            {sealed && (fingerprintUnlock || pin) && (
              <SystemTile icon="key-round" label={text("pin")} detail={text("pin-description")} checked={pin} op="setPin" />
            )}
            <NavTile icon="layout-grid" label={text("apps")} onClick={openAccess} />
          </Tiles>
        )}
        {!locked && ssh && <SshKeys ssh={ssh} />}
      </Sections>
    );
  };
}
