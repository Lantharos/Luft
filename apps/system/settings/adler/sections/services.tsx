import { createSignal, feed, post } from "@lantharos/adler";
import { Button, Dialog, Icon, Spinner, TextField, Switch, t } from "@luft/porcelain";
import { change, heading, read, row, segment, select, toggle } from "../controls";
import { command, computer, edit, Feature, jump, setDialog } from "./shared";

interface Network {
  wifi: boolean;
  radio: boolean;
  state: number;
  type: string;
  profiles: { device: string; path: string; title: string; wifi: boolean; active: boolean; connecting: boolean }[];
}
interface Account {
  id: string;
  name: string;
  user: string;
  provider: string;
}
interface Extension {
  id: string;
  name: string;
  description?: string;
  enabled: boolean;
  state: string;
  problem: string;
}
interface Bluetooth {
  adapters: { path: string; name: string; powered: boolean }[];
  devices: { path: string; name: string; connected: boolean }[];
}

const loading = () => (
  <view class="h-20 items-center justify-center">
    <Spinner />
  </view>
);
const missing = (id: string) => <view class="text-sm text-muted py-4">{t(id)}</view>;

function manual() {
  const close = () => setDialog(null);
  setDialog(() => () => {
    const servers = ["http", "https", "socks"].map((protocol) => {
      const [host, setHost] = createSignal(read<string>(protocol + ".host"));
      const [port, setPort] = createSignal(host() ? String(read(protocol + ".port")) : "");
      return { protocol, host, setHost, port, setPort };
    });
    const [skip, setSkip] = createSignal(read<string[]>("proxy.ignore-hosts").join(", "));
    const valid = () =>
      servers.some((server) => server.host().trim()) &&
      servers.every(
        ({ host, port }) =>
          !host().trim() ||
          (!host().includes("://") &&
            !/\s/.test(host().trim()) &&
            /^\d+$/.test(port()) &&
            Number(port()) > 0 &&
            Number(port()) <= 65535),
      );
    const save = () => {
      const values: Parameters<typeof change>[0] = {
        "proxy.ignore-hosts": skip()
          .split(/[,\s]+/)
          .filter(Boolean),
      };
      for (const { protocol, host, port } of servers) {
        values[protocol + ".host"] = host().trim();
        values[protocol + ".port"] = host().trim() ? Number(port()) : 0;
      }
      change({ ...values, "proxy.mode": "manual" });
      close();
    };
    return (
      <Dialog
        title={t("settings-page-proxy")}
        onClose={close}
        actions={<Button primary label={t("settings-adler-save")} disabled={() => !valid()} onClick={save} />}
      >
        {servers.map(({ protocol, host, setHost, port, setPort }) => (
          <view class="flex-col gap-2">
            <view>{t("settings-network-proxy-" + protocol)}</view>
            <view class="gap-2">
              <view class="grow w-0">
                <TextField label={t("settings-network-proxy-server")} value={host} onChange={setHost} />
              </view>
              <view class="w-[90px]">
                <TextField label={t("settings-network-proxy-port")} value={port} onChange={setPort} />
              </view>
            </view>
          </view>
        ))}
        <view class="flex-col gap-2">
          <view>{t("settings-network-proxy-skip")}</view>
          <TextField label={t("settings-network-proxy-skip")} value={skip} onChange={setSkip} />
        </view>
      </Dialog>
    );
  });
}

export function NetworkPage() {
  const status = feed<Network | null>("settings.network");
  const mode = () => read<string>("proxy.mode");
  const address = () => read<string>("proxy.autoconfig-url");
  const setup = () =>
    edit(
      t("settings-network-proxy-url"),
      address(),
      (url) => change({ "proxy.mode": "auto", "proxy.autoconfig-url": url }),
      (s) => /^https?:\/\/[^\s/]+/i.test(s),
    );
  return (
    <>
      {() => {
        const link = status();
        if (link === undefined) return loading();
        if (!link) return missing("settings-adler-network-unavailable");
        const connected = link.state >= 50;
        const wireless = link.type === "802-11-wireless";
        const kind = wireless
          ? "settings-network-wifi"
          : link.type === "802-3-ethernet"
            ? "settings-page-ethernet"
            : "settings-page-network";
        return (
          <Feature
            icon={wireless ? "wifi" : "ethernet-port"}
            title={t(kind)}
            description={t(connected ? "settings-network-link-connected" : "settings-network-link-disconnected")}
          >
            {link.radio && !computer().hidden.includes("network/wifi") && !computer().preview && (
              <view class="gap-3 items-center">
                <view>{t("settings-network-wifi")}</view>
                <Switch checked={link.wifi} label={t("settings-network-wifi")} onChange={(on) => command("wifi", { on })} />
              </view>
            )}
          </Feature>
        );
      }}
      {() => {
        const profiles = status()?.profiles.filter(
          (profile) => !computer().hidden.includes(profile.wifi ? "network/wifi" : "network/ethernet"),
        );
        if (!profiles?.length) return;
        return (
          <>
            {heading("settings-network-known-in-range")}
            {profiles.map((profile) => (
              <view class="items-center gap-3 h-[56px]">
                <Icon name={profile.wifi ? "wifi" : "ethernet-port"} />
                <view class="grow min-w-0 truncate">{profile.title}</view>
                {profile.connecting ? (
                  <Spinner />
                ) : computer().preview ? (
                  profile.active ? (
                    <Icon name="check" />
                  ) : null
                ) : (
                  <Button
                    label={t(profile.active ? "settings-network-disconnect" : "settings-network-connect")}
                    onClick={() =>
                      command(profile.active ? "disconnect" : "activate", { device: profile.device, path: profile.path })
                    }
                  />
                )}
              </view>
            ))}
          </>
        );
      }}
      {!computer().hidden.includes("post") && (
        <>
          {heading("settings-page-post")}
          {jump(
            t("settings-post-name"),
            "monitor",
            () => edit(t("settings-post-name"), read("post.name"), (name) => change({ "post.name": name })),
            () => read<string>("post.name") || computer().name,
          )}
          {select("post.visibility", "settings-post-visibility", ["no-one", "your-devices", "everyone"])}
          {toggle("post.copy-text", "settings-post-copy-text")}
          {toggle("post.copy-picture", "settings-post-copy-picture")}
        </>
      )}
      {!computer().hidden.includes("network/proxy") && (
        <>
          <view class="my-3 h-px bg-line" />
          {segment(
            "settings-network-proxy",
            mode,
            [
              ["none", "settings-network-proxy-off"],
              ["manual", "settings-network-proxy-manual"],
              ["auto", "settings-adler-automatic"],
            ],
            (next) => (next === "auto" ? setup() : next === "manual" ? manual() : change({ "proxy.mode": "none" })),
          )}
          {() => mode() === "manual" && jump(t("settings-network-connection-settings"), "network", manual)}
          {() => mode() === "auto" && jump(t("settings-network-proxy-url"), "network", setup, address)}
        </>
      )}
    </>
  );
}

export function BluetoothPage() {
  const bluetooth = feed<Bluetooth | null>("settings.bluetooth");
  return () => {
    const data = bluetooth();
    if (data === undefined) return loading();
    if (!data?.adapters.length) return <Feature icon="bluetooth" title={t("settings-bluetooth-missing")} />;
    return (
      <>
        {data.adapters.map((device) => (
          <Feature icon="bluetooth" title={device.name}>
            {!computer().preview && (
              <Switch
                label={device.name}
                checked={device.powered}
                onChange={(on) => command("bluetooth", { path: device.path, on })}
              />
            )}
          </Feature>
        ))}
        {data.devices.length > 0 && heading("settings-bluetooth-paired")}
        {data.devices.map((device) =>
          row(
            device.name,
            computer().preview ? (
              t(device.connected ? "settings-bluetooth-connected" : "settings-network-link-disconnected")
            ) : (
              <Button
                label={t(device.connected ? "settings-bluetooth-disconnect" : "settings-bluetooth-connect")}
                onClick={() => command("connect", { path: device.path, on: !device.connected })}
              />
            ),
          ),
        )}
      </>
    );
  };
}

export function AccountsPage() {
  const name = feed<string>("settings.name");
  const accounts = feed<Account[] | null>("settings.accounts");
  return (
    <>
      <Feature icon="user-round" title={() => name() ?? computer().user} description={computer().login}>
        {!computer().preview && (
          <Button
            label={t("settings-about-rename")}
            onClick={() =>
              edit(t("settings-accounts-name"), name() ?? computer().user, (value) => post("settings.name", value))
            }
          />
        )}
      </Feature>
      {heading("settings-accounts-online")}
      {() => {
        const data = accounts();
        if (data === undefined) return loading();
        if (!data) return missing("settings-accounts-unavailable");
        if (!data.length) return missing("settings-adler-accounts-empty");
        return data.map((account) => (
          <Feature icon="globe" title={account.name} description={account.user}>
            {!computer().preview && (
              <Button
                label={t("settings-about-rename")}
                onClick={() =>
                  edit(t("settings-accounts-name"), account.name, (name) => command("rename", { id: account.id, name }))
                }
              />
            )}
          </Feature>
        ));
      }}
    </>
  );
}

export function ExtensionsPage() {
  const extensions = feed<Extension[] | null>("settings.extensions");
  return () => {
    const data = extensions();
    if (data === undefined) return loading();
    if (!data) return missing("settings-extensions-unavailable");
    if (!data.length) return missing("settings-extensions-none");
    return data.map((extension) => (
      <Feature icon="puzzle" title={extension.name} description={extension.problem || extension.description}>
        {!computer().preview && (
          <Switch
            label={extension.name}
            checked={extension.enabled}
            onChange={(on) => command("extension", { id: extension.id, on })}
          />
        )}
      </Feature>
    ));
  };
}

export function Profiles() {
  const profile = feed<{ profiles: { Profile: string }[]; active: string } | null>("settings.power");
  return () => {
    const data = profile();
    if (!data || computer().preview) return;
    const labels: Record<string, string> = {
      "power-saver": "settings-power-profile-saver",
      balanced: "settings-power-profile-balanced",
      performance: "settings-power-profile-performance",
    };
    return segment(
      "settings-power-mode",
      () => data.active,
      data.profiles.map(({ Profile: key }) => [key, labels[key] ?? key]),
      (profile) => command("profile", { profile }),
    );
  };
}
