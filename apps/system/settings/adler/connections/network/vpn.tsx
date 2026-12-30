import { batch, copyText, createSignal } from "@lantharos/adler";
import { Button, Dialog, TextField, t } from "@luft/porcelain";
import type { WireGuardKeys } from "../../../src/lib/bindings";
import { setDialog } from "../../sections/shared";
import { Action, close, field, run, scroll } from "../common";

export function preshared(path: string) {
  const key = field("settings-network-wireguard-preshared-key", "", true);
  setDialog(() => () => (
    <Dialog
      title={t("settings-network-wireguard-add-preshared-key")}
      onClose={close}
      actions={
        <Action
          primary
          op="preshared"
          label={t("settings-network-wireguard-add")}
          disabled={() => key.get().trim().length !== 44}
          data={() => ({ path, key: key.get().trim() })}
          done={close}
        />
      }
    >
      {key.render()}
    </Dialog>
  ));
}

export const list = (text: string) =>
  text
    .trim()
    .split(/[,\s]+/)
    .filter(Boolean);
function keyEditor() {
  const [value, set] = createSignal("");
  const [publicKey, show] = createSignal("");
  const [copied, mark] = createSignal(false);
  const [invalid, fail] = createSignal(false);
  let revision = 0;
  function change(text: string, generated = "") {
    const id = ++revision;
    batch(() => {
      set(text);
      show(generated);
      mark(false);
      fail(false);
    });
    if (generated || text.trim().length !== 44) return;
    run<string>(
      "publicKey",
      text.trim(),
      (key) => {
        if (id === revision) show(key);
      },
      undefined,
      () => {
        if (id === revision) fail(true);
      },
    );
  }
  const label = t("settings-network-private-key");
  return {
    privateKey: () => value().trim(),
    publicKey,
    render: () => (
      <>
        <view class="flex-col gap-1 shrink-0">
          <view class="text-sm text-muted">{label}</view>
          <view class="shrink-0">
            <TextField secret label={label} value={value} onChange={change} placeholder="" />
          </view>
          {() =>
            invalid() && <view class="text-sm text-muted">{t("settings-network-wireguard-error-private-key")}</view>
          }
          {() =>
            publicKey() && (
              <view class="text-sm text-muted">{t("settings-network-wireguard-public-key", { key: publicKey() })}</view>
            )
          }
        </view>
        <view class="items-center gap-2">
          <Action<WireGuardKeys>
            op="keys"
            label={t("settings-network-wireguard-generate")}
            done={(pair) => change(pair.privateKey, pair.publicKey)}
          />
          {() =>
            publicKey() && (
              <Button
                label={t(copied() ? "settings-network-wireguard-copied" : "settings-network-wireguard-copy")}
                onClick={() => {
                  copyText(publicKey());
                  mark(true);
                }}
              />
            )
          }
        </view>
      </>
    ),
  };
}

export function wireguard() {
  const name = field("settings-network-name");
  const key = keyEditor();
  const addresses = field("settings-network-wireguard-addresses");
  const dns = field("settings-network-dns-servers");
  const server = field("settings-network-wireguard-server-key");
  const endpoint = field("settings-network-wireguard-endpoint");
  const allowed = field("settings-network-wireguard-allowed-ips");
  const shared = field("settings-network-wireguard-preshared-key", "", true);
  const alive = field("settings-network-wireguard-keepalive");
  const mtu = field("settings-network-mtu");
  const port = field("settings-listen-port");
  const valid = () =>
    name.get().trim() &&
    key.publicKey() &&
    server.get().trim().length === 44 &&
    endpoint.get().trim() &&
    list(allowed.get()).length &&
    list(addresses.get()).length &&
    (!shared.get() || shared.get().trim().length === 44) &&
    [alive, mtu, port].every((f) => /^\d*$/.test(f.get()) && Number(f.get()) <= 65535);
  const data = () => ({
    name: name.get().trim(),
    privateKey: key.privateKey(),
    addresses: list(addresses.get()),
    dns: list(dns.get()),
    mtu: Number(mtu.get()) || null,
    listenPort: Number(port.get()) || null,
    peers: [
      {
        publicKey: server.get().trim(),
        endpoint: endpoint.get().trim(),
        allowedIps: list(allowed.get()),
        presharedKey: shared.get().trim(),
        keepalive: Number(alive.get()) || null,
      },
    ],
  });
  setDialog(() => () => (
    <Dialog
      title={t("settings-network-wireguard")}
      onClose={close}
      size="medium"
      actions={
        <Action
          primary
          op="add"
          label={t("settings-network-wireguard-add")}
          disabled={() => !valid()}
          data={data}
          done={close}
        />
      }
    >
      {scroll(
        <>
          {name.render()}
          {key.render()}
          {addresses.render()}
          {server.render()}
          {endpoint.render()}
          {allowed.render()}
          {shared.render()}
          {alive.render()}
          {dns.render()}
          {mtu.render()}
          {port.render()}
        </>,
        365,
      )}
    </Dialog>
  ));
}
