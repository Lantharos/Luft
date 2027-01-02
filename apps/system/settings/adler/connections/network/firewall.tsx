import { createSignal, createTask } from "@lantharos/adler";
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
import {
  classifyNetwork,
  closePort,
  forgetFirewallApp,
  openPort,
  policy,
  readFirewallDetails,
  setFirewallAccess,
  type Extension,
  type Firewall,
  type FirewallAccess,
  type NetworkType,
  type PortNetworks,
  type Protocol,
} from "../../commands";
import { Action } from "../../shared/dialogs";
import { field } from "../../shared/form";
import { Managed } from "../../shared/managed";

const access = (id: FirewallAccess) => t(`settings-network-firewall-access-${id}`);

function askForPort(anywhere: boolean, reload: () => void) {
  openDialog((close) => {
    const port = field(t("settings-network-firewall-port-number"), "", {
      check: (text) =>
        !(/^\d+$/.test(text) && Number(text) >= 1 && Number(text) <= 65535) &&
        t("settings-network-firewall-error-port"),
    });
    const [protocol, setProtocol] = createSignal<Protocol>("tcp");
    const [networks, setNetworks] = createSignal<PortNetworks>("home");
    const opening = createTask(async () => {
      await openPort({ port: Number(port.get()), protocol: protocol(), networks: networks() });
      close();
      reload();
    });
    const ready = () => !!port.get() && port.valid();
    const open = () => void (ready() && !opening.busy() && opening.run());
    return (
      <Dialog
        title={t("settings-network-firewall-open-port")}
        size="medium"
        onClose={close}
        actions={
          <Button
            primary
            label={t("settings-network-firewall-open")}
            busy={opening.busy}
            disabled={() => !ready()}
            onClick={open}
          />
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
              options={(["home", "anywhere"] as const).map((id) => [id, access(id)] as const)}
              onChange={setNetworks}
            />
          )}
        </Group>
      </Dialog>
    );
  });
}

interface RulesProps {
  rules: Firewall;
  extensions: Extension[] | null;
  reload: () => void;
}

function Rules({ rules, extensions, reload }: RulesProps) {
  const { "home-networks": home, "public-access": anywhere } = policy().firewall;
  const choices: FirewallAccess[] = anywhere ? ["home", "anywhere", "blocked"] : ["home", "blocked"];
  const after = (work: Promise<void>) => void work.then(reload);
  const ports = new Intl.ListFormat(formats());
  const listening = extensions?.filter(({ enabled, listen }) => enabled && listen.length) ?? [];
  return (
    <Sections>
      {rules.networks.length > 0 && (
        <Group>
          {rules.networks.map(({ name, connection, networkType }) => {
            const kind = networkType ?? "public";
            const label = (id: NetworkType) => t(`settings-network-firewall-${id}`);
            if (!home) return <ValueRow label={name} detail={t("ui-row-managed")} value={label(kind)} />;
            return (
              <SelectRow
                label={name}
                detail={!networkType && t("settings-network-firewall-unchosen")}
                value={() => kind}
                options={(["home", "public"] as const).map((id) => [id, label(id)] as const)}
                onChange={(networkType) => after(classifyNetwork({ connection, networkType }))}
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
                onChange={(access) => after(setFirewallAccess({ kind, id, access }))}
              />
              <IconButton
                icon="x"
                label={t("settings-network-firewall-forget", { app: name })}
                onClick={() => after(forgetFirewallApp({ kind, id }))}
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
                label={open.port + " / " + t(`settings-network-firewall-${open.protocol}`)}
                detail={access(open.networks)}
              >
                <Action
                  label={t("settings-network-firewall-close-port")}
                  onClick={() => closePort(open).then(reload)}
                />
              </Row>
            ))}
          </Group>
        </Section>
      )}
    </Sections>
  );
}

export async function firewall() {
  const first = await readFirewallDetails();
  openDialog((close) => {
    const [state, update] = createSignal(first);
    const reload = () => void readFirewallDetails().then(update);
    return (
      <Dialog
        title={t("settings-page-firewall")}
        size="large"
        onClose={close}
        actions={() => {
          const { firewall } = policy();
          if (!state().rules) return null;
          if (!firewall["open-ports"]) return <Managed />;
          return (
            <Button
              label={t("settings-network-firewall-open-port-open")}
              onClick={() => askForPort(firewall["public-access"], reload)}
            />
          );
        }}
      >
        {() => {
          const { rules, extensions } = state();
          if (!rules) return <Empty icon="brick-wall-shield" title={t("settings-firewall-unavailable")} />;
          return <Rules rules={rules} extensions={extensions} reload={reload} />;
        }}
      </Dialog>
    );
  });
}
