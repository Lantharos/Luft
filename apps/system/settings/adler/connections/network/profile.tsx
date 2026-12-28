import { createSignal } from "@lantharos/adler";
import { Dialog, Switch, t } from "@luft/porcelain";
import type { Ip, Profile } from "../../../src/lib/bindings";
import { setDialog } from "../../sections/shared";
import { heading, row, segment } from "../../controls";
import { Action, close, field, run, scroll } from "../common";
import { list } from "./vpn";

function toggle(label: string, initial: boolean) {
  const [get, set] = createSignal(initial);
  return { get, render: () => row(t(label), <Switch checked={get} label={t(label)} onChange={set} />) };
}
function ipForm(family: string, ip: Ip) {
  const [method, setMethod] = createSignal(ip.method);
  const addresses = field("settings-network-ip-addresses", ip.addresses.join(", "));
  const gateway = field("settings-network-router", ip.gateway);
  const dns = field("settings-network-dns-servers", ip.dns.join(", "));
  const domains = field("settings-network-ip-search-domains", ip.search.join(", "));
  const automaticDns = toggle("settings-network-ip-automatic-dns", ip.automaticDns);
  const automaticRoutes = toggle("settings-network-ip-automatic-routes", ip.automaticRoutes);
  const configured = () => ["auto", "dhcp", "manual"].includes(method());
  return {
    valid: () => method() !== "manual" || !!list(addresses.get()).length,
    value: () => ({
      method: method(),
      addresses: configured() ? list(addresses.get()) : [],
      gateway: configured() ? gateway.get().trim() : "",
      dns: configured() ? list(dns.get()) : [],
      search: configured() ? list(domains.get()) : [],
      automaticDns: automaticDns.get(),
      automaticRoutes: automaticRoutes.get(),
      routes: configured() ? ip.routes : [],
    }),
    render: () => (
      <>
        {row(
          family,
          segment(
            "settings-network-ip-method",
            method,
            [
              ["auto", "settings-adler-automatic"],
              ["manual", "settings-network-ip-manual"],
              ["disabled", "settings-network-ip-disabled"],
            ],
            (v) => setMethod(String(v)),
          ),
        )}
        {() =>
          configured() && [
            addresses.render(),
            gateway.render(),
            automaticDns.render(),
            dns.render(),
            domains.render(),
            automaticRoutes.render(),
          ]
        }
      </>
    ),
  };
}
export function editProfile(path: string) {
  run<Profile>("profile", path, (profile) => {
    const name = field("settings-network-name", profile.name);
    const password = field("settings-network-password", "", true);
    const autoconnect = toggle("settings-network-autoconnect", profile.autoconnect);
    const allUsers = toggle("settings-network-all-users", profile.allUsers);
    const [metered, setMetered] = createSignal(profile.metered);
    const mtu = field("settings-network-mtu", profile.mtu ? String(profile.mtu) : "");
    const mac = field("settings-network-hardware-address", profile.mac);
    const ipv4 = ipForm("IPv4", profile.ipv4),
      ipv6 = ipForm("IPv6", profile.ipv6);
    const wireless = profile.wireless;
    const secret = wireless && !["open", "owe"].includes(wireless.security);
    const link = ["wifi", "wired"].includes(profile.kind);
    const data = () => ({
      path,
      profile: {
        ...profile,
        name: name.get().trim(),
        autoconnect: autoconnect.get(),
        allUsers: allUsers.get(),
        metered: metered(),
        ipv4: ipv4.value(),
        ipv6: ipv6.value(),
        mtu: Number(mtu.get()),
        mac: mac.get().trim(),
      },
      secret: password.get() || null,
    });
    setDialog(() => () => (
      <Dialog
        title={profile.name}
        onClose={close}
        width={610}
        actions={
          <Action
            primary
            op="save"
            label={t("settings-adler-save")}
            disabled={() => !name.get().trim() || !ipv4.valid() || !ipv6.valid() || !/^\d*$/.test(mtu.get())}
            data={data}
            done={close}
          />
        }
      >
        {scroll(
          <>
            {name.render()}
            {secret && password.render()}
            {autoconnect.render()}
            {allUsers.render()}
            {segment(
              "settings-network-metered",
              metered,
              [
                ["automatic", "settings-adler-automatic"],
                ["yes", "settings-network-metered-yes"],
                ["no", "settings-network-metered-no"],
              ],
              (v) => setMetered(v as Profile["metered"]),
            )}
            {heading("settings-network-advanced")}
            {link && [mac.render(), mtu.render()]}
            {ipv4.render()}
            {ipv6.render()}
          </>,
          355,
        )}
      </Dialog>
    ));
  });
}
