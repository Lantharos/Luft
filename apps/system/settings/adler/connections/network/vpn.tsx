import { copyText, createSignal } from "@lantharos/adler";
import { Button, Dialog, t } from "@luft/porcelain";
import type { WireGuardKeys } from "../../../src/lib/bindings";
import { setDialog } from "../../sections/shared";
import { Action, close, field, scroll } from "../common";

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
export function wireguard() {
  const name = field("settings-network-name");
  const privateKey = field("settings-network-private-key", "", true);
  const [keys, setKeys] = createSignal<WireGuardKeys | null>(null);
  const addresses = field("settings-network-wireguard-addresses");
  const dns = field("settings-network-dns-servers");
  const server = field("settings-network-wireguard-server-key");
  const endpoint = field("settings-network-wireguard-endpoint");
  const allowed = field("settings-network-wireguard-allowed-ips");
  const shared = field("settings-network-wireguard-preshared-key", "", true);
  const alive = field("settings-network-wireguard-keepalive");
  const mtu = field("settings-network-mtu");
  const port = field("settings-adler-listen-port");
  const valid = () =>
    name.get().trim() &&
    privateKey.get().trim().length === 44 &&
    server.get().trim().length === 44 &&
    endpoint.get().trim() &&
    list(allowed.get()).length &&
    list(addresses.get()).length &&
    (!shared.get() || shared.get().trim().length === 44) &&
    [alive, mtu, port].every((f) => /^\d*$/.test(f.get()) && Number(f.get()) <= 65535);
  const data = () => ({
    name: name.get().trim(),
    privateKey: privateKey.get().trim(),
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
      width={520}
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
          {privateKey.render()}
          <view class="items-center gap-2">
            <Action<WireGuardKeys>
              op="keys"
              label={t("settings-network-wireguard-generate")}
              done={(pair) => {
                privateKey.set(pair.privateKey);
                setKeys(pair);
              }}
            />
            {() =>
              keys()?.privateKey === privateKey.get() && (
                <Button label={t("settings-network-wireguard-copy")} onClick={() => copyText(keys()!.publicKey)} />
              )
            }
          </view>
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
