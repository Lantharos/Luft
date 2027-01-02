import { createSignal } from "@lantharos/adler";
import { Button, Dialog, Labelled, LinkRow, Group, openDialog, SelectRow, t, TextField } from "@lantharos/kontur";
import { change, read } from "../../shared/controls";
import { edit } from "../../shared/dialogs";
import { list } from "../../shared/form";

const names: Record<string, string> = {
  none: "settings-network-proxy-off",
  manual: "settings-network-proxy-manual",
  auto: "settings-network-automatic",
};

const mode = () => read<string>("proxy.mode");
const address = () => read<string>("proxy.autoconfig-url");
export const proxySummary = () => t(names[mode()]!);

function server(protocol: string) {
  const [host, setHost] = createSignal(read<string>(protocol + ".host"));
  const [port, setPort] = createSignal(host() ? String(read(protocol + ".port")) : "");
  const name = t("settings-network-proxy-" + protocol);
  const badHost = () => /:\/\/|\s/.test(host().trim());
  const badPort = () => !/^\d+$/.test(port()) || Number(port()) < 1 || Number(port()) > 65535;
  return {
    used: () => !!host().trim(),
    valid: () => !host().trim() || (!badHost() && !badPort()),
    value: () => ({
      [protocol + ".host"]: host().trim(),
      [protocol + ".port"]: host().trim() ? Number(port()) : 0,
    }),
    render: () => (
      <Labelled
        label={name}
        problem={() =>
          badHost()
            ? t("settings-network-proxy-error-host")
            : port() && badPort() && t("settings-network-proxy-error-port")
        }
      >
        <view class="gap-2">
          <view class="grow w-0 flex-col">
            <TextField
              label={t("settings-network-proxy-server.label", { protocol: name })}
              placeholder={t("settings-network-proxy-server")}
              value={host}
              onChange={setHost}
            />
          </view>
          <view class="w-[100px] flex-col">
            <TextField
              label={t("settings-network-proxy-port.label", { protocol: name })}
              placeholder={t("settings-network-proxy-port")}
              value={port}
              onChange={setPort}
            />
          </view>
        </view>
      </Labelled>
    ),
  };
}

function manual() {
  openDialog((close) => {
    const servers = ["http", "https", "socks"].map(server);
    const [skip, setSkip] = createSignal(read<string[]>("proxy.ignore-hosts").join(", "));
    const ready = () => servers.some(({ used }) => used()) && servers.every(({ valid }) => valid());
    const save = () => {
      change({
        ...Object.assign({}, ...servers.map(({ value }) => value())),
        "proxy.ignore-hosts": list(skip()),
        "proxy.mode": "manual",
      });
      close();
    };
    return (
      <Dialog
        title={t("settings-page-proxy")}
        size="medium"
        onClose={close}
        actions={<Button primary label={t("settings-network-save")} disabled={() => !ready()} onClick={save} />}
      >
        {servers.map(({ render }) => render())}
        <Labelled label={t("settings-network-proxy-skip")}>
          <TextField
            label={t("settings-network-proxy-skip")}
            placeholder="localhost, 127.0.0.1"
            value={skip}
            onChange={setSkip}
          />
        </Labelled>
      </Dialog>
    );
  });
}

function automatic() {
  edit(
    t("settings-network-proxy-url"),
    address(),
    (url) => change({ "proxy.mode": "auto", "proxy.autoconfig-url": url }),
    (url) => /^(https?|file):\/\/\S+$/i.test(url),
  );
}

export function proxy() {
  openDialog((close) => (
    <Dialog
      title={t("settings-network-proxy")}
      size="medium"
      onClose={close}
      actions={<Button primary label={t("ui-dialog-done")} onClick={close} />}
    >
      <Group>
        <SelectRow
          label={t("settings-network-proxy")}
          current={mode}
          options={["none", "manual", "auto"].map((id) => [id, t(names[id]!)] as const)}
          choose={(next) => {
            if (next === "auto") automatic();
            else if (next === "manual") manual();
            else change({ "proxy.mode": "none" });
          }}
        />
        {() => mode() === "manual" && <LinkRow label={t("settings-network-connection-settings")} onClick={manual} />}
        {() =>
          mode() === "auto" && <LinkRow label={t("settings-network-proxy-url")} value={address} onClick={automatic} />
        }
      </Group>
    </Dialog>
  ));
}
