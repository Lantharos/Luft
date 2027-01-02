import { batch, copyText, createSignal, createResource } from "@lantharos/adler";
import {
  Button,
  Dialog,
  Group,
  IconButton,
  Labelled,
  openDialog,
  PasswordField,
  Row,
  Section,
  Sections,
  t,
  ValueRow,
} from "@lantharos/kontur";
import {
  activateConnection,
  addWireguard,
  computer,
  deactivateConnection,
  forgetConnection,
  generateWireguardKey,
  importVpn,
  network,
  setPresharedKey,
  wireguardPublicKey,
} from "../../commands";
import { Action, confirm } from "../../shared/dialogs";
import { field, list } from "../../shared/form";
import { EXAMPLES, familyOf, isAddress, isNetwork } from "./profile/addresses";

const KEY = 44;
const isKey = (text: string) => text.length === KEY;
const number = (text: string) => !/^\d+$/.test(text) && t("settings-network-wireguard-error-keepalive");
/** Sends everything through the VPN. */
const EVERYWHERE = "0.0.0.0/0, ::/0";
const ranges = (text: string) =>
  !list(text).every((entry) => isNetwork(familyOf(entry), entry, false)) &&
  t("settings-network-error-route", { example: EXAMPLES[familyOf(text)].network });
const sharedKey = () =>
  field(t("settings-network-wireguard-preshared-key"), "", {
    secret: true,
    check: (text) => !isKey(text) && t("settings-network-wireguard-error-preshared-key"),
  });

function removeConnection(connection: string, name: string) {
  confirm({
    title: t("settings-network-remove-title", { name }),
    detail: t("settings-network-remove-description"),
    confirm: t("settings-network-remove-action"),
    onConfirm: () => forgetConnection(connection),
  });
}

function addSharedKey(path: string) {
  openDialog((close) => {
    const key = sharedKey();
    return (
      <Dialog
        title={t("settings-network-wireguard-add-preshared-key")}
        onClose={close}
        actions={
          <Action
            primary
            label={t("settings-network-wireguard-add")}
            disabled={() => !isKey(key.get())}
            onClick={() => setPresharedKey({ path, key: key.get() }).then(close)}
          />
        }
      >
        {key.render(undefined, true)}
      </Dialog>
    );
  });
}

function privateKey() {
  const [value, set] = createSignal("");
  const [copied, mark] = createSignal(false);
  const found = createResource(() => isKey(value().trim()) && value().trim(), wireguardPublicKey);
  const publicKey = () => found() ?? "";
  const { error } = found;
  const change = (text: string) =>
    batch(() => {
      set(text);
      mark(false);
    });
  const label = t("settings-network-private-key");
  return {
    get: () => value().trim(),
    publicKey,
    render: () => (
      <>
        <Labelled label={label} problem={() => !!error() && t("settings-network-wireguard-error-private-key")}>
          <view class="items-center gap-2">
            <PasswordField label={label} placeholder="" value={value} onChange={change} />
            <Action
              label={t("settings-network-wireguard-generate")}
              onClick={() => generateWireguardKey().then(change)}
            />
          </view>
        </Labelled>
        {() =>
          publicKey() && (
            <Group>
              <Row label={t("settings-network-wireguard-public-key", { key: publicKey() })}>
                <IconButton
                  icon={copied() ? "check" : "copy"}
                  label={t("settings-network-wireguard-copy")}
                  onClick={() => {
                    copyText(publicKey());
                    mark(true);
                  }}
                />
              </Row>
            </Group>
          )
        }
      </>
    ),
  };
}

function WireGuard({ close }: { close: () => void }) {
  const name = field(t("settings-network-name"));
  const key = privateKey();
  const addresses = field(t("settings-network-wireguard-addresses"), "", { check: ranges, placeholder: "10.0.0.2/32" });
  const dns = field(t("settings-network-dns-servers"), "", {
    check: (text) => {
      const address = list(text).find((entry) => !isAddress(familyOf(entry), entry));
      return !!address && t("settings-network-error-dns", { address });
    },
  });
  const server = field(t("settings-network-wireguard-server-key"), "", {
    check: (text) => !isKey(text) && t("settings-network-wireguard-error-server-key"),
  });
  const endpoint = field(t("settings-network-wireguard-endpoint"), "", {
    check: (text) => !/^\S+:\d+$/.test(text) && t("settings-network-wireguard-error-endpoint"),
    placeholder: "vpn.example.com:51820",
  });
  const allowed = field(t("settings-network-wireguard-allowed-ips"), EVERYWHERE, { check: ranges });
  const shared = sharedKey();
  const alive = field(t("settings-network-wireguard-keepalive"), "", { check: number });
  const mtu = field(t("settings-network-mtu"), "", { check: number });
  const port = field(t("settings-listen-port"), "", {
    check: (text) => !(/^\d+$/.test(text) && Number(text) <= 65535) && t("settings-network-firewall-error-port"),
  });
  const required = [name, server, endpoint, allowed, addresses];
  const checked = [server, shared, alive, mtu, port, endpoint, allowed, addresses, dns];
  const ready = () =>
    !!key.publicKey() && required.every((entry) => entry.get()) && checked.every((entry) => entry.valid());
  const add = () =>
    addWireguard({
      name: name.get(),
      privateKey: key.get(),
      addresses: list(addresses.get()),
      dns: list(dns.get()),
      mtu: Number(mtu.get()) || null,
      listenPort: Number(port.get()) || null,
      peers: [
        {
          publicKey: server.get(),
          endpoint: endpoint.get(),
          allowedIps: list(allowed.get()),
          presharedKey: shared.get(),
          keepalive: Number(alive.get()) || null,
        },
      ],
    }).then(close);
  return (
    <Dialog
      title={t("settings-network-wireguard")}
      size="medium"
      onClose={close}
      actions={<Action primary label={t("settings-network-wireguard-add")} disabled={() => !ready()} onClick={add} />}
    >
      {name.render(undefined, true)}
      {key.render()}
      {[addresses, server, endpoint, allowed, shared, alive, dns, mtu, port].map((entry) => entry.render())}
    </Dialog>
  );
}

export function vpns(editProfile: (path: string) => void) {
  const { preview } = computer();
  const saved = () =>
    (network()?.vpns ?? []).map(({ name, connection, active, managed, state, withoutPresharedKey }) => {
      if (preview) return <ValueRow label={name} value={t(`settings-network-link-${state}`)} />;
      return (
        <Row label={name} detail={!!active && t(`settings-network-link-${state}`)}>
          {!managed && withoutPresharedKey && (
            <Button
              label={t("settings-network-wireguard-add-preshared-key")}
              onClick={() => addSharedKey(connection)}
            />
          )}
          <Action
            label={t(active ? "settings-network-disconnect" : "settings-network-connect")}
            onClick={() => (active ? deactivateConnection(active) : activateConnection(connection))}
          />
          {!managed && (
            <>
              <IconButton
                icon="settings"
                label={t("settings-network-connection-settings")}
                onClick={() => editProfile(connection)}
              />
              <IconButton
                icon="trash-2"
                label={t("settings-network-remove-vpn")}
                onClick={() => removeConnection(connection, name)}
              />
            </>
          )}
        </Row>
      );
    });
  openDialog((close) => (
    <Dialog title={t("settings-network-vpn")} size="large" onClose={close}>
      <Sections>
        {() => !!network()?.vpns.length && <Group>{saved()}</Group>}
        {!preview && (
          <Section title={t("settings-network-vpn-add")}>
            <Group>
              <Row
                label={t("settings-network-wireguard-open")}
                onClick={() => openDialog((close) => <WireGuard close={close} />)}
              />
              <Row label={t("settings-network-vpn-import")}>
                <Action label={t("settings-network-choose-file")} onClick={importVpn} />
              </Row>
            </Group>
          </Section>
        )}
      </Sections>
    </Dialog>
  ));
}
