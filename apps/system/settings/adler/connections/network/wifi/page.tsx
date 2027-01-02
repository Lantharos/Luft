import { createEffect, createSignal, onCleanup, untrack } from "@lantharos/adler";
import { Button, Dialog, Group, openDialog, t } from "@lantharos/kontur";
import {
  joinWifi,
  network,
  onNetworkFailed,
  type Enterprise,
  type Failure,
  type Security,
  type WifiNetwork,
} from "../../../commands";
import { field } from "../../../shared/form";
import { enterprise, minimumPassword, SecurityRow } from "../profile/enterprise";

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
  void joinWifi({ device, ssid, security, password: "", hidden: false, enterprise: null, saved: null });

interface Start {
  problem?: string;
  enterprise?: Enterprise | null;
}

/** Joins a network in sight, or one that hides its name. */
export function join(device: string, known?: WifiNetwork, initial: Start = {}) {
  openDialog((close) => {
    const name = field(t("settings-network-hidden-name"), known?.ssid);
    const password = field(t("settings-network-password"), "", { secret: true });
    const eap = enterprise(initial.enterprise ?? undefined, () => password.set(""));
    const [security, secure] = createSignal<Security>(known?.security ?? "psk");
    const [problem, fail] = createSignal(initial.problem ?? "");
    const [busy, wait] = createSignal(false);
    const found = () => network()?.wifi?.networks.find(({ ssid }) => ssid === name.raw());
    setJoining(device);
    onCleanup(() => setJoining(null));

    onNetworkFailed((failure) => {
      if (failure.path !== device || !busy()) return;
      wait(false);
      fail(explain(failure, security()));
    });
    createEffect(() => {
      if (busy() && found()?.state === "connected") untrack(close);
    });

    const ready = () =>
      !!name.get() &&
      password.raw().length >= minimumPassword(security(), eap.tls()) &&
      (security() !== "enterprise" || eap.valid());
    const connect = async () => {
      if (!ready() || busy()) return;
      fail("");
      wait(true);
      const wanted = {
        device,
        ssid: name.raw(),
        hidden: !known,
        security: security(),
        password: secured(security()) ? password.raw() : "",
        saved: (known && found()?.saved) ?? null,
        enterprise: security() === "enterprise" ? eap.data() : null,
      };
      try {
        await joinWifi(wanted);
      } catch (error) {
        wait(false);
        fail((error as Error).message || t("settings-network-join-failed"));
      }
    };
    const simple = known && known.security !== "enterprise";
    return (
      <Dialog
        size={simple ? "small" : "large"}
        title={known ? t("settings-network-join", { network: known.ssid }) : t("settings-network-hidden")}
        onClose={close}
        actions={
          <Button
            primary
            label={t("settings-network-connect")}
            busy={busy}
            disabled={() => !ready()}
            onClick={() => void connect()}
          />
        }
      >
        {simple ? (
          password.render(() => void connect(), true)
        ) : (
          <Group>
            {!known && name.row()}
            {!known && (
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
