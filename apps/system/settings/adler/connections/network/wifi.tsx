import { createEffect, createSignal, onCleanup, untrack } from "@lantharos/adler";
import { feed } from "@lantharos/adler/shell";
import { Button, Dialog, Group, openDialog, t } from "@lantharos/kontur";
import { run } from "../../shared/bridge";
import { field } from "../../shared/form";
import type { Enterprise, Failure, Network, Security, WifiNetwork } from "../types";
import { enterprise, minimumPassword, SecurityRow } from "./profile/enterprise";

const status = feed<Network | null>("settings.network");
const failed = feed<Failure>("settings.network.failed");

/** The device an open dialog connects, which says itself what went wrong. */
const [joining, setJoining] = createSignal<string | null>(null);
export { joining };

export const secured = (security: Security) => security !== "open" && security !== "owe";

function explain({ reason }: Failure, security: Security) {
  if (reason !== "password") return t("settings-network-join-failed");
  return t(security === "enterprise" ? "settings-network-join-sign-in-failed" : "settings-network-join-wrong-password");
}

/** Joins a network that needs no password. */
export const joinOpen = (device: string, { ssid, security }: WifiNetwork) =>
  run("join", { device, ssid, security, enterprise: null });

interface Start {
  problem?: string;
  enterprise?: Enterprise | null;
}

/** Joins a network in sight, or one that hides its name. */
export function join(device: string, network?: WifiNetwork, initial: Start = {}) {
  openDialog((close) => {
    const name = field("settings-network-hidden-name", network?.ssid);
    const password = field("settings-network-password", "", { secret: true });
    const eap = enterprise(initial.enterprise ?? undefined, () => password.set(""));
    const [security, secure] = createSignal<Security>(network?.security ?? "psk");
    const [problem, fail] = createSignal(initial.problem ?? "");
    const [busy, wait] = createSignal(false);
    const found = () => status()?.wifi?.networks.find(({ ssid }) => ssid === name.raw());
    setJoining(device);
    onCleanup(() => setJoining(null));

    let last = untrack(failed);
    createEffect(() => {
      const failure = failed();
      if (!failure || failure === last) return;
      last = failure;
      if (failure.path !== device || !untrack(busy)) return;
      wait(false);
      fail(explain(failure, untrack(security)));
    });
    createEffect(() => {
      if (busy() && found()?.state === "connected") untrack(close);
    });

    const ready = () =>
      !!name.get() &&
      password.raw().length >= minimumPassword(security(), eap.tls()) &&
      (security() !== "enterprise" || eap.valid());
    const connect = () => {
      if (!ready() || busy()) return;
      fail("");
      wait(true);
      const data = {
        device,
        ssid: name.raw(),
        hidden: !network,
        security: security(),
        password: secured(security()) ? password.raw() : "",
        saved: network && found()?.saved,
        enterprise: security() === "enterprise" ? eap.data() : null,
      };
      run("join", data, undefined, undefined, (reason) => {
        wait(false);
        fail(reason || t("settings-network-join-failed"));
      });
    };
    const simple = network && network.security !== "enterprise";
    return (
      <Dialog
        size={simple ? "small" : "large"}
        title={network ? t("settings-network-join", { network: network.ssid }) : t("settings-network-hidden")}
        onClose={close}
        actions={
          <Button primary label={t("settings-network-connect")} busy={busy} disabled={() => !ready()} onClick={connect} />
        }
      >
        {simple ? (
          password.render(connect, true)
        ) : (
          <Group>
            {!network && name.row()}
            {!network && (
              <SecurityRow
                choices={["open", "owe", "wep", "psk", "sae", "enterprise"]}
                current={security}
                choose={(next) => {
                  password.set("");
                  secure(next);
                }}
              />
            )}
            {() => security() === "enterprise" && eap.rows()}
            {() => secured(security()) && password.row()}
          </Group>
        )}
        {() => problem() && <view class="text-body text-danger">{problem()}</view>}
      </Dialog>
    );
  });
}
