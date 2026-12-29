export { Accounts as AccountsPage } from "../accounts/online";
import { NavTile } from "../visual/navigation";
import { Connections } from "../connections/network";
import { createSignal } from "@lantharos/adler";
import { Button, Dialog, TextField, t } from "@luft/porcelain";
import { change, heading, read, segment, select, toggle } from "../controls";
import { computer, edit, jump, setDialog } from "./shared";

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
      <Connections
        proxy={() =>
          !computer().hidden.includes("network/proxy") && (
            <NavTile
              title={t("settings-network-proxy")}
              icon="globe"
              value={() =>
                t(
                  mode() === "auto"
                    ? "settings-adler-automatic"
                    : mode() === "manual"
                      ? "settings-network-proxy-manual"
                      : "settings-network-proxy-off",
                )
              }
              onClick={() =>
                setDialog(() => () => (
                  <Dialog title={t("settings-network-proxy")} onClose={() => setDialog(null)} width={480}>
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
                    {() => mode() === "manual" && jump(t("settings-network-connection-settings"), manual)}
                    {() => mode() === "auto" && jump(t("settings-network-proxy-url"), setup, address)}
                  </Dialog>
                ))
              }
            />
          )
        }
      />
      {!computer().hidden.includes("post") && (
        <>
          {heading("settings-page-post")}
          {jump(
            t("settings-post-name"),
            () => edit(t("settings-post-name"), read("post.name"), (name) => change({ "post.name": name })),
            () => read<string>("post.name") || computer().name,
          )}
          {select("post.visibility", "settings-post-visibility", ["no-one", "your-devices", "everyone"])}
          {toggle("post.copy-text", "settings-post-copy-text")}
          {toggle("post.copy-picture", "settings-post-copy-picture")}
        </>
      )}
    </>
  );
}
