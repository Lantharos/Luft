import { createSignal } from "@lantharos/adler";
import { Button, Dialog, Group, openDialog, Row, SelectRow, t } from "@luft/kontur";
import { createTask } from "../../shared/bridge";
import { Action } from "../../shared/dialogs";
import type { Enterprise, Security, WifiNetwork } from "../../shared/types";
import { choice, field } from "../../shared/form";

const inners = { peap: ["mschapv2", "gtc", "md5"], ttls: ["pap", "mschap", "mschapv2", "chap"], tls: [] };

function certificate(purpose: string, id: string, initial: string | null = null) {
  const [get, set] = createSignal(initial);
  const row = () => (
    <Row label={t(id)} detail={() => get()?.split("/").pop()}>
      <Action<string | null>
        op="certificate"
        data={() => purpose}
        label={t("settings-network-ca-file")}
        done={(path) => {
          if (path) set(path);
        }}
      />
    </Row>
  );
  return { get, row };
}

export function minimumPassword(security: Security, tls: boolean) {
  if (security === "enterprise") return tls ? 0 : 1;
  if (security === "wep") return 5;
  return security === "psk" || security === "sae" ? 8 : 0;
}

interface SecurityProps {
  choices: Security[];
  current: () => Security;
  choose: (security: Security) => void;
}

export function SecurityRow({ choices, current, choose }: SecurityProps) {
  return (
    <SelectRow
      label={t("settings-network-security")}
      current={current}
      options={choices.map((id) => [id, t("settings-network-security-" + id)] as const)}
      choose={choose}
    />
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
  const system = choice("settings-network-ca-system", initial?.systemCertificates ?? true);
  const [inner, setInner] = createSignal(initial?.inner ?? "mschapv2");
  const tls = () => method() === "tls";
  const valid = () =>
    !!username.get() && !!domain.get() && (system.get() || !!ca.get()) && (!tls() || (!!client.get() && !!key.get()));
  const data = () => ({
    method: method(),
    inner: inner(),
    identity: username.get(),
    anonymousIdentity: anonymous.get(),
    caCertificate: system.get() ? null : ca.get(),
    systemCertificates: system.get(),
    domain: domain.get(),
    clientCertificate: tls() ? client.get() : null,
    privateKey: tls() ? key.get() : null,
  });
  const rows = () => (
    <>
      <SelectRow
        label={t("settings-network-eap")}
        current={method}
        options={(["peap", "ttls", "tls"] as const).map((id) => [id, id.toUpperCase()] as const)}
        choose={(next) => {
          if (tls() !== (next === "tls")) resetSecret();
          setMethod(next);
          setInner("mschapv2");
        }}
      />
      {() =>
        !tls() && (
          <SelectRow
            label={t("settings-network-eap-inner")}
            current={inner}
            options={inners[method()].map((id) => [id, id.toUpperCase()] as const)}
            choose={setInner}
          />
        )
      }
      {username.row()}
      {anonymous.row()}
      {domain.row()}
      {system.row()}
      {() => !system.get() && ca.row()}
      {() => tls() && [client.row(), key.row()]}
    </>
  );
  return { tls, data, valid, rows };
}

/** Joins a network in sight, or one that hides its name. */
export function join(device: string, network?: WifiNetwork) {
  openDialog((close) => {
    const name = field("settings-network-hidden-name", network?.ssid);
    const password = field("settings-network-password", "", { secret: true });
    const eap = enterprise(undefined, () => password.set(""));
    const [security, secure] = createSignal<Security>(network?.security ?? "psk");
    const { busy, start } = createTask();
    const secured = () => security() !== "open" && security() !== "owe";
    const ready = () =>
      !!name.get() &&
      password.raw().length >= minimumPassword(security(), eap.tls()) &&
      (security() !== "enterprise" || eap.valid());
    const connect = () => {
      if (!ready() || busy()) return;
      const data = {
        device,
        ssid: name.raw(),
        hidden: !network,
        security: security(),
        password: secured() ? password.raw() : "",
        saved: network?.saved,
        enterprise: security() === "enterprise" ? eap.data() : null,
      };
      start("join", data, close);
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
            {() => secured() && password.row()}
          </Group>
        )}
      </Dialog>
    );
  });
}
