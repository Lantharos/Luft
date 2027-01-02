import { createSignal, createResource } from "@lantharos/adler";
import { Button, Empty, FieldRow, Group, Loading, Section, Sections, SelectRow, t } from "@lantharos/kontur";
import { readProfile, saveProfile, type Ip, type Profile } from "../../../commands";
import { Action } from "../../../shared/dialogs";
import { choice, field, list } from "../../../shared/form";
import { EXAMPLES, isAddress, isDomain, isNetwork, type Family } from "./addresses";
import { routes } from "./routes";
import { linkSettings, wifiSettings } from "./security";

const METHODS = ["auto", "manual", "link-local", "disabled"];
const FAMILY_NAMES = { ipv4: "IPv4", ipv6: "IPv6" };
const NAMED = ["manual", "link-local", "disabled", "dhcp", "shared", "ignore"] as const;

/** Whether a method takes addresses and the like of one’s own. */
const configurable = (method: string) => ["auto", "dhcp", "manual"].includes(method);

function methodName(method: string) {
  if (method === "auto") return t("settings-network-automatic");
  const named = NAMED.find((name) => name === method);
  return named ? t(`settings-network-ip-${named}`) : method;
}

function ipForm(family: Family, ip: Ip) {
  const example = EXAMPLES[family];
  const bad = (text: string, fine: (entry: string) => boolean) => list(text).find((entry) => !fine(entry));
  const methods = METHODS.includes(ip.method) ? METHODS : [...METHODS, ip.method];
  const [method, setMethod] = createSignal(ip.method);
  const custom = routes(family, ip.routes);
  const addresses = field(t("settings-network-ip-addresses"), ip.addresses.join(", "), {
    check: (text) =>
      !!bad(text, (entry) => isNetwork(family, entry, true)) &&
      t("settings-network-error-address", { example: example.address }),
    placeholder: example.address,
  });
  const gateway = field(t("settings-network-router"), ip.gateway, {
    check: (text) => !isAddress(family, text) && t("settings-network-error-router", { example: example.router }),
    placeholder: example.router,
  });
  const dns = field(t("settings-network-dns-servers"), ip.dns.join(", "), {
    check: (text) => {
      const address = bad(text, (entry) => isAddress(family, entry));
      return !!address && t("settings-network-error-dns", { address });
    },
  });
  const domains = field(t("settings-network-ip-search-domains"), ip.search.join(", "), {
    check: (text) => {
      const domain = bad(text, isDomain);
      return !!domain && t("settings-network-error-search-domain", { domain });
    },
  });
  const automaticDns = choice(t("settings-network-ip-automatic-dns"), ip.automaticDns);
  const automaticRoutes = choice(t("settings-network-ip-automatic-routes"), ip.automaticRoutes);
  const configured = () => configurable(method());
  const entries = (text: string) => (configured() ? list(text) : []);
  return {
    valid: () =>
      !configured() ||
      ([addresses, gateway, dns, domains, custom].every((entry) => entry.valid()) &&
        (method() !== "manual" || !!addresses.get())),
    value: () => ({
      method: method(),
      addresses: entries(addresses.get()),
      gateway: configured() ? gateway.get() : "",
      dns: entries(dns.get()),
      search: entries(domains.get()),
      automaticDns: automaticDns.get(),
      automaticRoutes: automaticRoutes.get(),
      routes: configured() ? custom.value() : [],
    }),
    render: () => (
      <Section title={FAMILY_NAMES[family]}>
        <Group>
          <SelectRow
            label={t("settings-network-ip-method")}
            value={method}
            options={methods.map((id) => [id, methodName(id)] as const)}
            onChange={setMethod}
          />
          {() =>
            configured() && [
              addresses.row(),
              gateway.row(),
              automaticDns.row(),
              dns.row(),
              domains.row(),
              automaticRoutes.row(),
              custom.rows(),
            ]
          }
        </Group>
      </Section>
    ),
  };
}

function Editor({ path, profile, back }: { path: string; profile: Profile; back: () => void }) {
  const [name, rename] = createSignal(profile.name);
  const autoconnect = choice(t("settings-network-autoconnect"), profile.autoconnect);
  const allUsers = choice(t("settings-network-all-users"), profile.allUsers);
  const [metered, setMetered] = createSignal(profile.metered);
  const ipv4 = ipForm("ipv4", profile.ipv4);
  const ipv6 = ipForm("ipv6", profile.ipv6);
  const link = ["wifi", "wired"].includes(profile.kind) ? linkSettings(profile) : null;
  const wifi = profile.wireless ? wifiSettings(path, profile.wireless) : null;
  const ready = () =>
    !!name().trim() && wifi?.valid() !== false && link?.valid() !== false && ipv4.valid() && ipv6.valid();
  const changed = () => ({
    path,
    profile: {
      ...profile,
      ...link?.data(),
      wireless: wifi?.data() ?? null,
      name: name().trim(),
      autoconnect: autoconnect.get(),
      allUsers: allUsers.get(),
      metered: metered(),
      ipv4: ipv4.value(),
      ipv6: ipv6.value(),
    },
    secret: wifi?.secret() ?? null,
  });
  const actions = (
    <view class="items-center gap-2">
      <Button label={t("settings-network-cancel")} onClick={back} />
      <Action
        primary
        label={t("settings-network-save")}
        disabled={() => !ready()}
        onClick={() => saveProfile(changed()).then(back)}
      />
    </view>
  );
  return (
    <Sections>
      <Section title={profile.name} action={actions}>
        <Group>
          <FieldRow label={t("settings-network-name")} value={name} onChange={rename} />
          {wifi?.rows()}
          {autoconnect.row()}
          {allUsers.row()}
          <SelectRow
            label={t("settings-network-metered")}
            value={metered}
            options={[
              ["automatic", t("settings-network-metered-automatic")],
              ["yes", t("settings-network-metered-yes")],
              ["no", t("settings-network-metered-no")],
            ]}
            onChange={setMetered}
          />
        </Group>
      </Section>
      {link && (
        <Section title={t("settings-network-advanced")}>
          <Group>{link.rows()}</Group>
        </Section>
      )}
      {ipv4.render()}
      {ipv6.render()}
    </Sections>
  );
}

export function ProfileEditor({ path, back }: { path: string; back: () => void }) {
  const profile = createResource(() => path, readProfile);
  const { error } = profile;
  return () => {
    const loaded = profile();
    if (loaded) return <Editor path={path} profile={loaded} back={back} />;
    return error() ? (
      <Empty icon="triangle-alert" title={error()!.message} />
    ) : (
      <Loading label={t("settings-network-connection-settings")} />
    );
  };
}
