import { batch, createSignal } from "@lantharos/adler";
import { colors, Icon, Row, SelectRow, t } from "@lantharos/kontur";
import { run } from "../../../shared/bridge";
import { Action } from "../../../shared/dialogs";
import { field } from "../../../shared/form";
import type { Enterprise, Security } from "../../types";
import { isDomain } from "./addresses";

const inners = { peap: ["mschapv2", "gtc", "md5"], ttls: ["pap", "mschap", "mschapv2", "chap"], tls: [] };

function certificate(purpose: "client" | "key", id: string, initial: string | null = null) {
  const [get, set] = createSignal(initial);
  const row = () => (
    <Row label={t(id)} detail={() => get() && fileName(get()!)}>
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
      value={current}
      options={choices.map((id) => [id, t("settings-network-security-" + id)] as const)}
      onChange={choose}
    />
  );
}

const fileName = (path: string) => path.split("/").pop()!;

/** What proves that a network is the real one. */
function authority(initial?: Enterprise) {
  const [file, setFile] = createSignal(initial?.caCertificate ?? "");
  const [checks, check] = createSignal<"system" | "file" | "none">(
    !initial || initial.systemCertificates ? "system" : initial.caCertificate ? "file" : "none",
  );
  const pick = () =>
    run<string | null>("certificate", "authority", (path) => {
      if (!path) return;
      batch(() => {
        setFile(path);
        check("file");
      });
    });
  const options = () => [
    ["system", t("settings-network-ca-system")] as const,
    ...(file() ? [["file", fileName(file())] as const] : []),
    ["pick", t(file() ? "settings-network-ca-another-file" : "settings-network-ca-file")] as const,
    ["none", t("settings-network-ca-none")] as const,
  ];
  return {
    checks,
    file,
    row: () => (
      <SelectRow<"system" | "file" | "pick" | "none">
        label={t("settings-network-ca")}
        value={checks}
        options={options()}
        onChange={(next) => (next === "pick" ? pick() : check(next))}
      />
    ),
  };
}

export function enterprise(initial: Enterprise | undefined, resetSecret: () => void) {
  const username = field("settings-network-username", initial?.identity);
  const anonymous = field("settings-network-anonymous-identity", initial?.anonymousIdentity);
  const domain = field("settings-network-server-domain", initial?.domain, {
    check: (text) => !isDomain(text) && "settings-network-error-domain",
    placeholder: "example.com",
  });
  const ca = authority(initial);
  const checked = () => ca.checks() !== "none";
  const client = certificate("client", "settings-network-client-certificate", initial?.clientCertificate);
  const key = certificate("key", "settings-network-private-key", initial?.privateKey);
  const [method, setMethod] = createSignal<Enterprise["method"]>(initial?.method ?? "peap");
  const [inner, setInner] = createSignal(initial?.inner ?? "mschapv2");
  const tls = () => method() === "tls";
  const valid = () => !!username.get() && (!checked() || domain.valid()) && (!tls() || (!!client.get() && !!key.get()));
  const data = () => ({
    method: method(),
    inner: inner(),
    identity: username.get(),
    anonymousIdentity: anonymous.get(),
    caCertificate: ca.checks() === "file" ? ca.file() : null,
    systemCertificates: ca.checks() === "system",
    domain: checked() ? domain.get() : "",
    clientCertificate: tls() ? client.get() : null,
    privateKey: tls() ? key.get() : null,
  });
  const rows = () => (
    <>
      <SelectRow
        label={t("settings-network-eap")}
        value={method}
        options={(["peap", "ttls", "tls"] as const).map((id) => [id, id.toUpperCase()] as const)}
        onChange={(next) => {
          if (tls() !== (next === "tls")) resetSecret();
          setMethod(next);
          setInner("mschapv2");
        }}
      />
      {() =>
        !tls() && (
          <SelectRow
            label={t("settings-network-eap-inner")}
            value={inner}
            options={inners[method()].map((id) => [id, id.toUpperCase()] as const)}
            onChange={setInner}
          />
        )
      }
      {username.row()}
      {anonymous.row()}
      {ca.row}
      {() => checked() && domain.row()}
      {() =>
        (!checked() || !domain.get()) && (
          <Row
            leading={<Icon name="shield-alert" size={18} color={colors.warning} />}
            label={t("settings-network-unverified")}
          />
        )
      }
      {() => tls() && [client.row(), key.row()]}
    </>
  );
  return { tls, data, valid, rows };
}
