import { batch, copyText, createSignal } from "@lantharos/adler";
import { feed } from "@lantharos/adler/shell";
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
import { createTask, run } from "../../shared/bridge";
import { Action, confirm } from "../../shared/dialogs";
import { computer } from "../../shared/system";
import type { Network, WireGuardKeys } from "../types";
import { field, list, type Wrong } from "../../shared/form";
import { EXAMPLES, familyOf, isAddress, isNetwork } from "./profile/addresses";

const KEY = 44;
const isKey = (text: string) => text.length === KEY;
const number = (text: string) => !/^\d+$/.test(text) && "settings-network-wireguard-error-keepalive";
/** Sends everything through the VPN. */
const EVERYWHERE = "0.0.0.0/0, ::/0";
const ranges = (text: string): Wrong =>
  !list(text).every((entry) => isNetwork(familyOf(entry), entry, false)) && [
    "settings-network-error-route",
    { example: EXAMPLES[familyOf(text)].network },
  ];
const sharedKey = () =>
  field("settings-network-wireguard-preshared-key", "", {
    secret: true,
    check: (text) => !isKey(text) && "settings-network-wireguard-error-preshared-key",
  });

function removeConnection(connection: string, name: string) {
  confirm({
    title: t("settings-network-remove-title", { name }),
    detail: t("settings-network-remove-description"),
    confirm: t("settings-network-remove-action"),
    op: "remove",
    data: connection,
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
            op="preshared"
            label={t("settings-network-wireguard-add")}
            disabled={() => !isKey(key.get())}
            data={() => ({ path, key: key.get() })}
            done={close}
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
  const [publicKey, show] = createSignal("");
  const [copied, mark] = createSignal(false);
  const [invalid, fail] = createSignal(false);
  let revision = 0;
  function change(text: string, generated = "") {
    const current = ++revision;
    batch(() => {
      set(text);
      show(generated);
      mark(false);
      fail(false);
    });
    if (generated || !isKey(text.trim())) return;
    run<string>(
      "publicKey",
      text.trim(),
      (key) => current === revision && show(key),
      undefined,
      () => current === revision && fail(true),
    );
  }
  const label = t("settings-network-private-key");
  return {
    get: () => value().trim(),
    publicKey,
    render: () => (
      <>
        <Labelled label={label} problem={() => invalid() && t("settings-network-wireguard-error-private-key")}>
          <view class="items-center gap-2">
            <PasswordField label={label} placeholder="" value={value} onChange={(text) => change(text)} />
            <Action<WireGuardKeys>
              op="keys"
              label={t("settings-network-wireguard-generate")}
              done={(pair) => change(pair.privateKey, pair.publicKey)}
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
  const name = field("settings-network-name");
  const key = privateKey();
  const addresses = field("settings-network-wireguard-addresses", "", { check: ranges, placeholder: "10.0.0.2/32" });
  const dns = field("settings-network-dns-servers", "", {
    check: (text) => {
      const address = list(text).find((entry) => !isAddress(familyOf(entry), entry));
      return !!address && ["settings-network-error-dns", { address }];
    },
  });
  const server = field("settings-network-wireguard-server-key", "", {
    check: (text) => !isKey(text) && "settings-network-wireguard-error-server-key",
  });
  const endpoint = field("settings-network-wireguard-endpoint", "", {
    check: (text) => !/^\S+:\d+$/.test(text) && "settings-network-wireguard-error-endpoint",
    placeholder: "vpn.example.com:51820",
  });
  const allowed = field("settings-network-wireguard-allowed-ips", EVERYWHERE, { check: ranges });
  const shared = sharedKey();
  const alive = field("settings-network-wireguard-keepalive", "", { check: number });
  const mtu = field("settings-network-mtu", "", { check: number });
  const port = field("settings-listen-port", "", {
    check: (text) => !(/^\d+$/.test(text) && Number(text) <= 65535) && "settings-network-firewall-error-port",
  });
  const required = [name, server, endpoint, allowed, addresses];
  const checked = [server, shared, alive, mtu, port, endpoint, allowed, addresses, dns];
  const ready = () =>
    !!key.publicKey() && required.every((entry) => entry.get()) && checked.every((entry) => entry.valid());
  const { busy, start } = createTask();
  const add = () =>
    start(
      "add",
      {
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
      },
      close,
    );
  return (
    <Dialog
      title={t("settings-network-wireguard")}
      size="medium"
      onClose={close}
      actions={
        <Button primary label={t("settings-network-wireguard-add")} busy={busy} disabled={() => !ready()} onClick={add} />
      }
    >
      {name.render(undefined, true)}
      {key.render()}
      {[addresses, server, endpoint, allowed, shared, alive, dns, mtu, port].map((entry) => entry.render())}
    </Dialog>
  );
}

export function vpns(editProfile: (path: string) => void) {
  const status = feed<Network | null>("settings.network");
  const { preview } = computer();
  const saved = () =>
    (status()?.vpns ?? []).map(({ name, connection, active, managed, state, withoutPresharedKey }) => {
      if (preview) return <ValueRow label={name} value={t("settings-network-link-" + state)} />;
      return (
        <Row label={name} detail={!!active && t("settings-network-link-" + state)}>
          {!managed && withoutPresharedKey && (
            <Button label={t("settings-network-wireguard-add-preshared-key")} onClick={() => addSharedKey(connection)} />
          )}
          <Action
            label={t(active ? "settings-network-disconnect" : "settings-network-connect")}
            op={active ? "deactivate" : "activate"}
            data={() => active || { connection }}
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
        {() => !!status()?.vpns.length && <Group>{saved()}</Group>}
        {!preview && (
          <Section title={t("settings-network-vpn-add")}>
            <Group>
              <Row
                label={t("settings-network-wireguard-open")}
                onClick={() => openDialog((close) => <WireGuard close={close} />)}
              />
              <Row label={t("settings-network-vpn-import")}>
                <Action label={t("settings-network-choose-file")} op="import" />
              </Row>
            </Group>
          </Section>
        )}
      </Sections>
    </Dialog>
  ));
}
