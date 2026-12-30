import { createSignal } from "@lantharos/adler";
import { Button, Switch, t } from "@luft/porcelain";
import type { Ip, Profile } from "../../../src/lib/bindings";
import { dropdown } from "../../devices/dropdown";
import { Group, heading, row, segment } from "../../controls";
import { Action, field, run, loading } from "../common";
import { routes } from "./routes";
import { linkSettings, wifiSettings } from "./security";
import { list } from "./vpn";

function toggle(label: string, initial: boolean) {
  const [get, set] = createSignal(initial);
  return { get, render: () => row(t(label), <Switch checked={get} label={t(label)} onChange={set} />) };
}
function ipForm(family: string, ip: Ip) {
  const methods = ["auto", "manual", "link-local", "disabled"];
  if (!methods.includes(ip.method)) methods.push(ip.method);
  const [method, setMethod] = createSignal(ip.method);
  const label = (value: string) => {
    if (value === "auto") return t("settings-network-automatic");
    if (["manual", "link-local", "disabled", "dhcp", "shared", "ignore"].includes(value))
      return t("settings-network-ip-" + value);
    return value;
  };
  const customRoutes = routes(ip.routes);
  const addresses = field("settings-network-ip-addresses", ip.addresses.join(", "));
  const gateway = field("settings-network-router", ip.gateway);
  const dns = field("settings-network-dns-servers", ip.dns.join(", "));
  const domains = field("settings-network-ip-search-domains", ip.search.join(", "));
  const automaticDns = toggle("settings-network-ip-automatic-dns", ip.automaticDns);
  const automaticRoutes = toggle("settings-network-ip-automatic-routes", ip.automaticRoutes);
  const configured = () => ["auto", "dhcp", "manual"].includes(method());
  return {
    valid: () => (!configured() || customRoutes.valid()) && (method() !== "manual" || !!list(addresses.get()).length),
    value: () => ({
      method: method(),
      addresses: configured() ? list(addresses.get()) : [],
      gateway: configured() ? gateway.get().trim() : "",
      dns: configured() ? list(dns.get()) : [],
      search: configured() ? list(domains.get()) : [],
      automaticDns: automaticDns.get(),
      automaticRoutes: automaticRoutes.get(),
      routes: configured() ? customRoutes.value() : [],
    }),
    render: () => (
      <>
        {row(
          family,
          dropdown(
            family,
            methods.map((id) => ({ id, label: label(id) })),
            method,
            setMethod,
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
            customRoutes.render(),
          ]
        }
      </>
    ),
  };
}
export function ProfileEditor({ path, back }: { path: string; back: () => void }) {
  const [loaded, setProfile] = createSignal<Profile | undefined>(undefined);
  const [problem, setError] = createSignal("");
  run<Profile>("profile", path, setProfile, undefined, setError);
  return () => {
    const profile = loaded();
    if (!profile)
      return problem() ? (
        <Group>
          <view class="py-3">{problem}</view>
        </Group>
      ) : (
        loading()
      );
    const name = field("settings-network-name", profile.name);
    const autoconnect = toggle("settings-network-autoconnect", profile.autoconnect);
    const allUsers = toggle("settings-network-all-users", profile.allUsers);
    const [metered, setMetered] = createSignal(profile.metered);
    const ipv4 = ipForm("IPv4", profile.ipv4),
      ipv6 = ipForm("IPv6", profile.ipv6);
    const link = ["wifi", "wired"].includes(profile.kind) ? linkSettings(profile) : null;
    const wifi = profile.wireless ? wifiSettings(path, profile.wireless) : null;
    const data = () => ({
      path,
      profile: {
        ...profile,
        ...link?.data(),
        wireless: wifi?.data() ?? null,
        name: name.get().trim(),
        autoconnect: autoconnect.get(),
        allUsers: allUsers.get(),
        metered: metered(),
        ipv4: ipv4.value(),
        ipv6: ipv6.value(),
      },
      secret: wifi?.secret() ?? null,
    });
    return (
      <>
        <view class="items-center gap-3 mb-3">
          <view class="grow min-w-0 truncate text-[18px] font-semibold">{profile.name}</view>
          <Button label={t("settings-network-cancel")} onClick={back} />
          <Action
            primary
            op="save"
            label={t("settings-network-save")}
            disabled={() =>
              wifi?.valid() === false || link?.valid() === false || !name.get().trim() || !ipv4.valid() || !ipv6.valid()
            }
            data={data}
            done={back}
          />
        </view>
        <Group>
          <view class="flex-col py-3 gap-2">
            {name.render()}
            {wifi?.render()}
            {autoconnect.render()}
            {allUsers.render()}
            {segment(
              "settings-network-metered",
              metered,
              [
                ["automatic", "settings-network-automatic"],
                ["yes", "settings-network-metered-yes"],
                ["no", "settings-network-metered-no"],
              ],
              (v) => setMetered(v as Profile["metered"]),
            )}
          </view>
        </Group>
        {link && (
          <>
            {heading("settings-network-advanced")}
            <Group>
              <view class="flex-col py-3 gap-2">{link.render()}</view>
            </Group>
          </>
        )}
        {[ipv4, ipv6].map((ip) => (
          <Group spaced>
            <view class="flex-col py-2 gap-2">{ip.render()}</view>
          </Group>
        ))}
      </>
    );
  };
}
