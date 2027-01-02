import { createSignal } from "@lantharos/adler";
import {
  Button,
  Dialog,
  Empty,
  formats,
  Group,
  IconButton,
  openDialog,
  Row,
  Section,
  Sections,
  SelectRow,
  Select,
  t,
  ValueRow,
} from "@lantharos/kontur";
import { createTask, run } from "../../shared/bridge";
import { Action } from "../../shared/dialogs";
import type { Firewall, FirewallApp } from "../types";
import type { Extension } from "../../../../schelf/adler/extensions/types";
import { field } from "../../shared/form";
import { Managed } from "../../shared/managed";
import { policy } from "../../shell/visibility";

interface State {
  rules: Firewall | null;
  extensions: Extension[] | null;
}

type Access = FirewallApp["access"];
const access = (id: string) => t("settings-network-firewall-access-" + id);

function openPort(anywhere: boolean, reload: () => void) {
  openDialog((close) => {
    const port = field("settings-network-firewall-port-number", "", {
      check: (text) =>
        !(/^\d+$/.test(text) && Number(text) >= 1 && Number(text) <= 65535) && "settings-network-firewall-error-port",
    });
    const [protocol, setProtocol] = createSignal("tcp");
    const [networks, setNetworks] = createSignal("home");
    const { busy, start } = createTask();
    const ready = () => !!port.get() && port.valid();
    const open = () => {
      if (!ready() || busy()) return;
      start("openPort", { port: Number(port.get()), protocol: protocol(), networks: networks() }, () => {
        close();
        reload();
      });
    };
    return (
      <Dialog
        title={t("settings-network-firewall-open-port")}
        size="medium"
        onClose={close}
        actions={
          <Button primary label={t("settings-network-firewall-open")} busy={busy} disabled={() => !ready()} onClick={open} />
        }
      >
        {port.render(open, true)}
        <Group>
          <SelectRow
            label={t("settings-network-firewall-protocol")}
            value={protocol}
            options={[
              ["tcp", t("settings-network-firewall-tcp")],
              ["udp", t("settings-network-firewall-udp")],
            ]}
            onChange={setProtocol}
          />
          {anywhere && (
            <SelectRow
              label={t("settings-page-network")}
              value={networks}
              options={["home", "anywhere"].map((id) => [id, access(id)] as const)}
              onChange={setNetworks}
            />
          )}
        </Group>
      </Dialog>
    );
  });
}

function Rules({ rules, extensions, reload }: State & { rules: Firewall; reload: () => void }) {
  const { "home-networks": home, "public-access": anywhere } = policy()!.firewall;
  const choices = (anywhere ? ["home", "anywhere", "blocked"] : ["home", "blocked"]) as Access[];
  const ports = new Intl.ListFormat(formats());
  const listening = extensions?.filter(({ enabled, listen }) => enabled && listen.length) ?? [];
  return (
    <Sections>
      {rules.networks.length > 0 && (
        <Group>
          {rules.networks.map(({ name, connection, networkType }) => {
            const kind = networkType ?? "public";
            const label = (id: string) => t("settings-network-firewall-" + id);
            if (!home) return <ValueRow label={name} detail={t("ui-row-managed")} value={label(kind)} />;
            return (
              <SelectRow
                label={name}
                detail={!networkType && t("settings-network-firewall-unchosen")}
                value={() => kind}
                options={(["home", "public"] as const).map((id) => [id, label(id)] as const)}
                onChange={(networkType) => run("classify", { connection, networkType }, reload)}
              />
            );
          })}
        </Group>
      )}
      <Section title={t("settings-network-firewall-apps")}>
        <Group>
          {!rules.apps.length && <Row label={t("settings-network-firewall-apps-none")} />}
          {rules.apps.map(({ name, kind, id, access: allowed }) => (
            <Row label={name}>
              <Select
                label={t("settings-network-firewall-access-label", { app: name })}
                value={() => (!anywhere && allowed === "anywhere" ? "home" : allowed)}
                options={choices.map((choice) => [choice, access(choice)] as const)}
                onChange={(access) => run("appAccess", { kind, id, access }, reload)}
              />
              <IconButton
                icon="x"
                label={t("settings-network-firewall-forget", { app: name })}
                onClick={() => run("forgetApp", { kind, id }, reload)}
              />
            </Row>
          ))}
        </Group>
      </Section>
      {!extensions && <view class="text-body text-muted">{t("settings-extensions-unavailable")}</view>}
      {listening.length > 0 && (
        <Section title={t("settings-network-firewall-extensions")}>
          <Group>
            {listening.map(({ name, listen }) => (
              <ValueRow
                label={name}
                value={t("settings-network-firewall-extension-ports", {
                  count: listen.length,
                  ports: ports.format(listen.map(String)),
                })}
              />
            ))}
          </Group>
        </Section>
      )}
      {rules.openPorts.length > 0 && (
        <Section title={t("settings-network-firewall-services")}>
          <Group>
            {rules.openPorts.map((open) => (
              <Row
                label={open.port + " / " + t("settings-network-firewall-" + open.protocol)}
                detail={access(open.networks)}
              >
                <Action op="closePort" data={() => open} label={t("settings-network-firewall-close-port")} done={reload} />
              </Row>
            ))}
          </Group>
        </Section>
      )}
    </Sections>
  );
}

export function firewall() {
  run<State>("firewallDetails", undefined, (first) =>
    openDialog((close) => {
      const [state, update] = createSignal(first);
      const reload = () => run<State>("firewallDetails", undefined, update);
      return (
        <Dialog
          title={t("settings-page-firewall")}
          size="large"
          onClose={close}
          actions={() => {
            const { firewall } = policy()!;
            if (!state().rules) return null;
            if (!firewall["open-ports"]) return <Managed />;
            return (
              <Button
                label={t("settings-network-firewall-open-port-open")}
                onClick={() => openPort(firewall["public-access"], reload)}
              />
            );
          }}
        >
          {() => {
            const { rules, ...rest } = state();
            if (!rules) return <Empty icon="brick-wall-shield" title={t("settings-firewall-unavailable")} />;
            return <Rules rules={rules} {...rest} reload={reload} />;
          }}
        </Dialog>
      );
    }),
  );
}
