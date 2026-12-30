import { allowedPath } from "../visibility";
import { onSection } from "../launch";
export { Accounts as AccountsPage } from "../accounts/online";
import { choices } from "../devices/tiles";
import { NavTile } from "../visual/navigation";
import { Connections } from "../connections/network";
import { createSignal } from "@lantharos/adler";
import { Button, Icon, colors, Dialog, TextField, t } from "@luft/porcelain";
import { Action } from "../connections/common";
import { change, Group, heading, read, segment, toggle } from "../controls";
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
        actions={<Button primary label={t("settings-network-save")} disabled={() => !valid()} onClick={save} />}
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
          <TextField
            label={t("settings-network-proxy-skip")}
            placeholder="localhost, 127.0.0.1"
            value={skip}
            onChange={setSkip}
          />
        </view>
      </Dialog>
    );
  });
}

function PostOptions() {
  const folder = () => read<string>("post.folder");
  const save = (path: string | null) => {
    if (path !== null) change({ "post.folder": path });
  };
  const name = t("settings-post-name");
  return (
    <>
      {heading("settings-page-post")}
      <Group>
        {jump(
          name,
          () =>
            edit(
              name,
              read("post.name"),
              (value) => change({ "post.name": value }),
              () => true,
            ),
          () => read<string>("post.name") || computer().name,
        )}
        <view class="gap-2 py-2 items-center flex-wrap">
          <view class="grow min-w-0 flex-col gap-1">
            <view class="text-[15px] font-medium">{t("settings-post-folder")}</view>
            <view class="text-sm text-muted truncate">
              {() => folder().split("/").filter(Boolean).at(-1) || t("settings-post-folder-default")}
            </view>
          </view>
          {() => folder() && <Button label={t("settings-post-folder-downloads")} onClick={() => save("")} />}
          {!computer().preview && (
            <Action
              op="postFolder"
              label={t("settings-post-folder-change")}
              data={() => ({ title: t("settings-post-choose-folder"), from: folder() })}
              done={save}
            />
          )}
        </view>
        {toggle("post.copy-text", "settings-post-copy-text")}
        {toggle("post.copy-picture", "settings-post-copy-picture")}
      </Group>
    </>
  );
}

export function NetworkPage({ editProfile }: import("../pages").Navigation) {
  const mode = () => read<string>("proxy.mode");
  const address = () => read<string>("proxy.autoconfig-url");
  const setup = () =>
    edit(
      t("settings-network-proxy-url"),
      address(),
      (url) => change({ "proxy.mode": "auto", "proxy.autoconfig-url": url }),
      (s) => /^https?:\/\/[^\s/]+/i.test(s),
    );
  const proxy = () =>
    setDialog(() => () => (
      <Dialog title={t("settings-network-proxy")} onClose={() => setDialog(null)} size="medium">
        {segment(
          "settings-network-proxy",
          mode,
          [
            ["none", "settings-network-proxy-off"],
            ["manual", "settings-network-proxy-manual"],
            ["auto", "settings-network-automatic"],
          ],
          (next) => (next === "auto" ? setup() : next === "manual" ? manual() : change({ "proxy.mode": "none" })),
        )}
        {() => mode() === "manual" && jump(t("settings-network-connection-settings"), manual)}
        {() => mode() === "auto" && jump(t("settings-network-proxy-url"), setup, address)}
      </Dialog>
    ));
  onSection("network/proxy", proxy);
  return (
    <>
      <Connections
        editProfile={editProfile}
        proxy={() =>
          allowedPath("network/proxy") && (
            <NavTile
              title={t("settings-network-proxy")}
              icon="globe"
              value={() =>
                t(
                  mode() === "auto"
                    ? "settings-network-automatic"
                    : mode() === "manual"
                      ? "settings-network-proxy-manual"
                      : "settings-network-proxy-off",
                )
              }
              onClick={proxy}
            />
          )
        }
        post={
          allowedPath("post") &&
          choices(
            "settings-post-visibility",
            ["no-one", "your-devices", "everyone"].map((id) => ({ id, label: t("settings-post-visibility-" + id) })),
            () => read<string>("post.visibility"),
            (id) => change({ "post.visibility": id }),
            (id, on) => () => (
              <Icon
                name={id === "no-one" ? "eye-off" : id === "everyone" ? "globe" : "users-round"}
                size={26}
                color={on() ? colors.accent : colors.muted}
              />
            ),
          )
        }
        extras={allowedPath("post") && (() => <PostOptions />)}
      />
    </>
  );
}
