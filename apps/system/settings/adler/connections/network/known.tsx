import { createEffect, untrack } from "@lantharos/adler";
import { feed } from "@lantharos/adler/shell";
import { Dialog, Group, IconButton, Row, Select, t } from "@lantharos/kontur";
import { run } from "../../shared/bridge";
import { confirm } from "../../shared/dialogs";
import type { Network, NetworkType } from "../types";
import { allowedPath, policy } from "../../shell/visibility";

interface Saved {
  connection: string;
  name: string;
  networkType: NetworkType | null;
  managed: boolean;
  wired?: boolean;
}

const status = feed<Network | null>("settings.network");
const kinds: NetworkType[] = ["home", "public"];
const kindName = (kind: NetworkType) => t("settings-network-firewall-" + kind);

/** Every network this computer has joined, in sight or not. */
export function knownNetworks(): Saved[] {
  const { known, knownWired } = status()!;
  return [
    ...(allowedPath("network/ethernet") ? knownWired.map((network) => ({ ...network, wired: true })) : []),
    ...(allowedPath("network/wifi") ? known.map(({ ssid, ...network }) => ({ ...network, name: ssid })) : []),
  ];
}

const forget = ({ connection, name, wired }: Saved) =>
  confirm({
    title: t(wired ? "settings-network-remove-title" : "settings-network-forget-title", { name, network: name }),
    detail: t(wired ? "settings-network-remove-description" : "settings-network-forget-description"),
    confirm: t(wired ? "settings-network-remove-action" : "settings-network-forget.button"),
    op: "remove",
    data: connection,
  });

function Kind({ connection, name, networkType }: Saved) {
  const kind = networkType ?? "public";
  if (!policy()!.firewall["home-networks"]) return <view class="text-body text-muted">{kindName(kind)}</view>;
  return (
    <Select
      label={name}
      value={() => kind}
      options={kinds.map((id) => [id, kindName(id)] as const)}
      onChange={(networkType) => run("classify", { connection, networkType })}
    />
  );
}

export function Known({ close, editProfile }: { close: () => void; editProfile: (path: string) => void }) {
  createEffect(() => {
    if (!knownNetworks().length) untrack(close);
  });
  const near = () => new Set(status()!.wifi?.networks.map(({ ssid }) => ssid));
  return (
    <Dialog title={t("settings-network-known")} size="medium" onClose={close}>
      <Group>
        {() =>
          knownNetworks().map((network) => {
            const { connection, name, managed, wired } = network;
            return (
              <Row
                icon={wired ? "ethernet-port" : "wifi"}
                label={name}
                detail={() =>
                  managed ? t("ui-row-managed") : !wired && near().has(name) && t("settings-network-known-in-range")
                }
              >
                <Kind {...network} />
                {!managed && (
                  <>
                    <IconButton
                      icon="settings"
                      label={t("settings-network-connection-settings")}
                      onClick={() => editProfile(connection)}
                    />
                    <IconButton
                      icon="trash-2"
                      label={t(wired ? "settings-network-remove-connection" : "settings-network-forget")}
                      onClick={() => forget(network)}
                    />
                  </>
                )}
              </Row>
            );
          })
        }
      </Group>
    </Dialog>
  );
}
