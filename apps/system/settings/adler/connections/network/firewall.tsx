import { createSignal } from "@lantharos/adler";
import { Button, Dialog, t } from "@luft/porcelain";
import type { Firewall } from "../../../src/lib/bindings";
import { setDialog } from "../../sections/shared";
import { heading, row, segment, segmentLabel } from "../../controls";
import { Action, close, field, run, scroll } from "../common";

function openPort() {
  const port = field("settings-network-firewall-port-number");
  const [protocol, setProtocol] = createSignal("tcp");
  const [networks, setNetworks] = createSignal("home");
  setDialog(() => () => (
    <Dialog
      title={t("settings-network-firewall-open-port")}
      onClose={close}
      width={500}
      actions={
        <Action
          primary
          op="openPort"
          label={t("settings-network-firewall-open")}
          disabled={() => !/^\d+$/.test(port.get()) || Number(port.get()) < 1 || Number(port.get()) > 65535}
          data={() => ({ port: Number(port.get()), protocol: protocol(), networks: networks() })}
          done={firewall}
        />
      }
    >
      {port.render()}
      {segment(
        "settings-network-firewall-protocol",
        protocol,
        [
          ["tcp", "TCP"],
          ["udp", "UDP"],
        ],
        (v) => setProtocol(String(v)),
      )}
      {segment(
        "settings-page-network",
        networks,
        [
          ["home", "settings-network-firewall-access-home"],
          ["anywhere", "settings-network-firewall-access-anywhere"],
        ],
        (v) => setNetworks(String(v)),
      )}
    </Dialog>
  ));
}
export function firewall() {
  run<Firewall | null>("firewall", undefined, (data) =>
    setDialog(() => () => (
      <Dialog
        title={t("settings-page-firewall")}
        onClose={close}
        width={590}
        actions={data && <Button label={t("settings-network-firewall-open-port-open")} onClick={openPort} />}
      >
        {data ? (
          scroll(
            <>
              {data.networks.map((n) =>
                segmentLabel(
                  n.name,
                  () => n.networkType ?? "",
                  [
                    ["home", "settings-network-firewall-home"],
                    ["public", "settings-network-firewall-public"],
                  ],
                  (networkType) => run("classify", { connection: n.connection, networkType }, firewall),
                ),
              )}
              {heading("settings-network-firewall-apps")}
              {!data.apps.length && <view class="text-muted text-sm">{t("settings-network-firewall-apps-none")}</view>}
              {data.apps.map((app) => (
                <view class="flex-col">
                  {row(
                    app.name,
                    <Action
                      op="forgetApp"
                      data={() => ({ kind: app.kind, id: app.id })}
                      label={t("settings-bluetooth-forget")}
                      done={firewall}
                    />,
                  )}
                  {segment(
                    "settings-page-network",
                    () => app.access,
                    ["home", "anywhere", "blocked"].map((id) => [id, "settings-network-firewall-access-" + id]),
                    (access) => run("appAccess", { kind: app.kind, id: app.id, access }, firewall),
                  )}
                </view>
              ))}
              {data.openPorts.length > 0 && heading("settings-network-firewall-services")}
              {data.openPorts.map((p) =>
                row(
                  p.port + " / " + p.protocol.toUpperCase() + " · " + t("settings-network-firewall-access-" + p.networks),
                  <Action op="closePort" data={() => p} label={t("settings-network-firewall-close-port")} done={firewall} />,
                ),
              )}
            </>,
          )
        ) : (
          <view>{t("settings-adler-firewall-unavailable")}</view>
        )}
      </Dialog>
    )),
  );
}
