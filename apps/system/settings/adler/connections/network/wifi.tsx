import { createSignal } from "@lantharos/adler";
import { Dialog, Switch, t } from "@luft/porcelain";
import type { WifiNetwork, Security } from "../../../src/lib/bindings";
import { segment, row } from "../../controls";
import { setDialog } from "../../sections/shared";
import { Action, close, field, scroll } from "../common";

function certificate(purpose: string, label: string) {
  const [get, set] = createSignal<string | null>(null);
  const render = () =>
    row(
      t(label),
      <view class="gap-2 items-center">
        <view class="text-sm text-muted truncate" style={{ maxWidth: 150 }}>
          {() => get()?.split("/").pop()}
        </view>
        <Action<string | null>
          op="certificate"
          data={() => purpose}
          label={t("settings-network-ca-file")}
          done={(value) => {
            if (value) set(value);
          }}
        />
      </view>,
    );
  return { get, render };
}

function enterprise() {
  const username = field("settings-network-username");
  const anonymous = field("settings-network-anonymous-identity");
  const domain = field("settings-network-server-domain");
  const ca = certificate("authority", "settings-network-ca");
  const client = certificate("client", "settings-network-client-certificate");
  const key = certificate("key", "settings-network-private-key");
  const [method, setMethod] = createSignal("peap");
  const [system, setSystem] = createSignal(true);
  const [inner, setInner] = createSignal("mschapv2");
  const tls = () => method() === "tls";
  const valid = () =>
    username.get().trim() && domain.get().trim() && (system() || ca.get()) && (!tls() || (client.get() && key.get()));
  const data = () => ({
    method: method(),
    inner: inner(),
    identity: username.get().trim(),
    anonymousIdentity: anonymous.get().trim(),
    caCertificate: system() ? null : ca.get(),
    systemCertificates: system(),
    domain: domain.get().trim(),
    clientCertificate: tls() ? client.get() : null,
    privateKey: tls() ? key.get() : null,
  });
  const render = () => (
    <>
      {segment(
        "settings-network-eap",
        method,
        [
          ["peap", "PEAP"],
          ["ttls", "TTLS"],
          ["tls", "TLS"],
        ],
        (v) => {
          setMethod(String(v));
          setInner("mschapv2");
        },
      )}
      {() =>
        !tls() &&
        segment(
          "settings-network-eap-inner",
          inner,
          (method() === "ttls" ? ["pap", "mschap", "mschapv2", "chap"] : ["mschapv2", "gtc", "md5"]).map((id) => [
            id,
            id.toUpperCase(),
          ]),
          (v) => setInner(String(v)),
        )
      }
      {username.render()}
      {anonymous.render()}
      {domain.render()}
      {row(
        t("settings-network-ca-system"),
        <Switch label={t("settings-network-ca-system")} checked={system} onChange={setSystem} />,
      )}
      {() => !system() && ca.render()}
      {() => tls() && [client.render(), key.render()]}
    </>
  );
  return { tls, data, valid, render };
}

export function join(device: string, network?: WifiNetwork) {
  const name = field("settings-network-hidden-name", network?.ssid);
  const password = field("settings-network-password", "", true);
  const eap = enterprise();
  const [security, set] = createSignal<Security>(network?.security ?? "psk");
  const secured = () => !["open", "owe"].includes(security());
  const minimum = () => (security() === "enterprise" ? (eap.tls() ? 0 : 1) : security() === "wep" ? 5 : 8);
  const invalid = () =>
    !name.get().trim() || (secured() && password.get().length < minimum()) || (security() === "enterprise" && !eap.valid());
  const data = () => ({
    device,
    ssid: name.get(),
    hidden: !network,
    security: security(),
    password: secured() ? password.get() : "",
    saved: network?.saved,
    enterprise: security() === "enterprise" ? eap.data() : null,
  });
  setDialog(() => () => (
    <Dialog
      width={network && network.security !== "enterprise" ? 422 : 572}
      title={network ? t("settings-network-join", { network: network.ssid }) : t("settings-network-hidden")}
      onClose={close}
      actions={<Action primary op="join" label={t("settings-network-connect")} data={data} disabled={invalid} done={close} />}
    >
      {!network && name.render()}
      {!network &&
        segment(
          "settings-network-security",
          security,
          [
            ["open", "settings-network-security-open"],
            ["owe", "OWE"],
            ["wep", "WEP"],
            ["psk", "WPA2"],
            ["sae", "WPA3"],
            ["enterprise", "EAP"],
          ],
          (v) => set(v as Security),
        )}
      {() =>
        security() === "enterprise"
          ? scroll(
              <>
                {eap.render()}
                {password.render()}
              </>,
              245,
            )
          : secured()
            ? password.render()
            : null
      }
    </Dialog>
  ));
}
