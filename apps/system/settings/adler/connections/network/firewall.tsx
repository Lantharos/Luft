import { createSignal } from "@lantharos/adler";
import { Button, Dialog, IconButton, formats, t } from "@luft/porcelain";
import type { Extension, Firewall, FirewallPolicy } from "../../../src/lib/bindings";
import { dialog, setDialog } from "../../sections/shared";
import { Group, heading, row, segment, segmentLabel } from "../../controls";
import { dropdown } from "../../devices/dropdown";
import { Action, close, field, run, scroll } from "../common";

function openPort(publicAccess: boolean) {
  const port = field("settings-network-firewall-port-number");
  const [protocol, setProtocol] = createSignal("tcp");
  const [networks, setNetworks] = createSignal("home");
  setDialog(() => () => (
    <Dialog
      title={t("settings-network-firewall-open-port")}
      onClose={close}
      size="medium"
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
      {publicAccess &&
        segment(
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
type FirewallDetails = { rules: Firewall | null; extensions: Extension[] | null; policy: FirewallPolicy };

export function firewall() {
  const owner = dialog();
  run<FirewallDetails>("firewallDetails", undefined, ({ rules, extensions, policy }) => {
    if (dialog() !== owner) return;
    const listening = extensions?.filter((ext) => ext.enabled && ext.listen.length);
    const ports = new Intl.ListFormat(formats);
    const publicAccess = policy["public-access"];
    const choices = (publicAccess ? ["home", "anywhere", "blocked"] : ["home", "blocked"]).map((id) => ({
      id,
      label: t("settings-network-firewall-access-" + id),
    }));
    setDialog(() => () => (
      <Dialog
        title={t("settings-page-firewall")}
        onClose={close}
        size="large"
        actions={
          rules &&
          policy["open-ports"] && (
            <Button label={t("settings-network-firewall-open-port-open")} onClick={() => openPort(publicAccess)} />
          )
        }
      >
        {rules ? (
          scroll(
            <>
              {rules.networks.map((n) =>
                policy["home-networks"]
                  ? segmentLabel(
                      n.name,
                      () => n.networkType ?? "public",
                      [
                        ["home", "settings-network-firewall-home"],
                        ["public", "settings-network-firewall-public"],
                      ],
                      (networkType) => run("classify", { connection: n.connection, networkType }, firewall),
                    )
                  : row(
                      n.name,
                      <view class="text-sm text-muted">
                        {t("settings-network-firewall-" + (n.networkType ?? "public"))}
                      </view>,
                    ),
              )}
              {heading("settings-network-firewall-apps")}
              {!rules.apps.length ? (
                <view class="text-muted text-sm">{t("settings-network-firewall-apps-none")}</view>
              ) : (
                <Group>
                  {rules.apps.map((app) =>
                    row(
                      app.name,
                      <view class="items-center gap-2">
                        {dropdown(
                          t("settings-network-firewall-access-label", { app: app.name }),
                          choices,
                          () => (!publicAccess && app.access === "anywhere" ? "home" : app.access),
                          (access) => run("appAccess", { kind: app.kind, id: app.id, access }, firewall),
                        )}
                        <IconButton
                          icon="x"
                          label={t("settings-network-firewall-forget", { app: app.name })}
                          onClick={() => run("forgetApp", { kind: app.kind, id: app.id }, firewall)}
                        />
                      </view>,
                    ),
                  )}
                </Group>
              )}
              {!listening && <view class="text-sm text-muted">{t("settings-extensions-unavailable")}</view>}
              {listening && listening.length > 0 && (
                <>
                  {heading("settings-network-firewall-extensions")}
                  <Group>
                    {listening.map((ext) =>
                      row(
                        ext.name,
                        <view class="text-sm text-muted min-w-0">
                          {t("settings-network-firewall-extension-ports", {
                            count: ext.listen.length,
                            ports: ports.format(ext.listen.map(String)),
                          })}
                        </view>,
                      ),
                    )}
                  </Group>
                </>
              )}
              {rules.openPorts.length > 0 && (
                <>
                  {heading("settings-network-firewall-services")}
                  <Group>
                    {rules.openPorts.map((p) =>
                      row(
                        p.port +
                          " / " +
                          t("settings-network-firewall-" + p.protocol) +
                          " · " +
                          t("settings-network-firewall-access-" + p.networks),
                        <Action
                          op="closePort"
                          data={() => p}
                          label={t("settings-network-firewall-close-port")}
                          done={firewall}
                        />,
                      ),
                    )}
                  </Group>
                </>
              )}
            </>,
          )
        ) : (
          <view>{t("settings-firewall-unavailable")}</view>
        )}
      </Dialog>
    ));
  });
}
