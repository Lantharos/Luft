import { createSignal } from "@lantharos/adler";
import { Dialog, Switch, t } from "@luft/porcelain";
import type { Enterprise, WifiNetwork, Security } from "../../../src/lib/bindings";
import { segment, row } from "../../controls";
import { dropdown } from "../../devices/dropdown";
import { setDialog } from "../../sections/shared";
import { Action, close, field, scroll } from "../common";

function certificate(purpose: string, label: string, initial: string | null = null) {
  const [get, set] = createSignal(initial);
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

export function minimumPassword(security: Security, tls: boolean) {
  if (security === "enterprise") return tls ? 0 : 1;
  if (security === "wep") return 5;
  return security === "psk" || security === "sae" ? 8 : 0;
}

export function securityChoice(choices: Security[], security: () => Security, change: (choice: Security) => void) {
  return row(
    t("settings-network-security"),
    dropdown(
      t("settings-network-security-type"),
      choices.map((id) => ({ id, label: t("settings-network-security-" + id) })),
      security,
      change,
    ),
  );
}

export function enterprise(initial: Enterprise | undefined, resetSecret: () => void) {
  const username = field("settings-network-username", initial?.identity);
  const anonymous = field("settings-network-anonymous-identity", initial?.anonymousIdentity);
  const domain = field("settings-network-server-domain", initial?.domain);
  const ca = certificate("authority", "settings-network-ca", initial?.caCertificate);
  const client = certificate("client", "settings-network-client-certificate", initial?.clientCertificate);
  const key = certificate("key", "settings-network-private-key", initial?.privateKey);
  const [method, setMethod] = createSignal<Enterprise["method"]>(initial?.method ?? "peap");
  const [system, setSystem] = createSignal(initial?.systemCertificates ?? true);
  const [inner, setInner] = createSignal(initial?.inner ?? "mschapv2");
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
          if (tls() !== (v === "tls")) resetSecret();
          setMethod(v as Enterprise["method"]);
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
  const eap = enterprise(undefined, () => password.set(""));
  const [security, set] = createSignal<Security>(network?.security ?? "psk");
  const secured = () => !["open", "owe"].includes(security());
  const invalid = () =>
    !name.get().trim() ||
    password.get().length < minimumPassword(security(), eap.tls()) ||
    (security() === "enterprise" && !eap.valid());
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
      size={network && network.security !== "enterprise" ? "small" : "large"}
      title={network ? t("settings-network-join", { network: network.ssid }) : t("settings-network-hidden")}
      onClose={close}
      actions={
        <Action primary op="join" label={t("settings-network-connect")} data={data} disabled={invalid} done={close} />
      }
    >
      {!network && name.render()}
      {!network &&
        securityChoice(["open", "owe", "wep", "psk", "sae", "enterprise"], security, (choice) => {
          password.set("");
          set(choice);
        })}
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
