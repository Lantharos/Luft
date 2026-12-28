import { join } from "./network/wifi";
import { wireguard, preshared } from "./network/vpn";
import { editProfile } from "./network/profile";
import { firewall } from "./network/firewall";
import { createEffect, feed } from "@lantharos/adler";
import { Button, Dialog, Switch, t, Spinner, IconButton } from "@luft/porcelain";
import type { Network, Failure } from "../../src/lib/bindings";
import { heading, row } from "../controls";
import { computer, Feature, setDialog, jump } from "../sections/shared";
import { Action, loading, close, confirm, run, scroll, message } from "./common";

export function Connections() {
  const status = feed<Network | null>("settings.network");
  const failed = feed<Failure>("settings.network.failed");
  let previous = failed();
  createEffect(() => {
    const problem = failed();
    if (!problem || problem === previous) return;
    previous = problem;
    const wifi = status()?.wifi;
    const target = wifi?.networks.find((n) => n.ssid === problem.name);
    if (problem.reason === "password" && target && wifi) join(wifi.device, target);
    else message(t("settings-network-connect-failed"), problem.name);
  });
  const { hidden, preview } = computer();
  return () => {
    const data = status();
    if (data === undefined) return loading();
    if (!data) return <Feature title={t("settings-adler-network-unavailable")} icon="wifi" />;
    const { wifi, wired, airplane, vpns, known } = data;
    const active = wifi?.networks.find((n) => n.state === "connected");
    const edit = (path: string) => (
      <IconButton icon="settings" label={t("settings-network-connection-settings")} onClick={() => editProfile(path)} />
    );
    const remove = (path: string, name: string) =>
      confirm(
        t("settings-network-remove-title", { name }),
        t("settings-network-remove-description"),
        t("settings-network-remove-action"),
        "remove",
        path,
      );
    return (
      <>
        {wifi && !hidden.includes("network/wifi") && (
          <>
            <Feature
              title={t("settings-network-wifi")}
              icon="wifi"
              description={
                active?.ssid ??
                t(
                  !wifi.hardwareEnabled
                    ? "settings-network-wifi-hardware-off"
                    : wifi.enabled
                      ? "settings-network-link-disconnected"
                      : "settings-network-wifi-off",
                )
              }
            >
              {!preview && wifi.hardwareEnabled && (
                <Switch label={t("settings-network-wifi")} checked={wifi.enabled} onChange={(on) => run("wifi", on)} />
              )}
            </Feature>
            {wifi.enabled && (
              <>
                <view class="items-center justify-between">
                  {heading("settings-network-known-in-range")}
                  {!preview && <Action op="scan" label={t("settings-adler-scan")} data={() => wifi.device} />}
                </view>
                {wifi.networks.map((n) =>
                  row(
                    n.ssid,
                    <view class="items-center gap-3">
                      <view class="text-sm text-muted">{n.strength + "%"}</view>
                      {!preview && n.saved && known.some((k) => k.connection === n.saved && !k.managed) && edit(n.saved)}
                      {n.state === "connecting" ? (
                        <Spinner />
                      ) : (
                        !preview && (
                          <Button
                            label={t(n.state === "connected" ? "settings-network-disconnect" : "settings-network-connect")}
                            onClick={() =>
                              n.state === "connected"
                                ? run("disconnect", wifi.device)
                                : n.saved
                                  ? run("activate", { device: wifi.device, connection: n.saved })
                                  : join(wifi.device, n)
                            }
                          />
                        )
                      )}
                    </view>,
                  ),
                )}
                {!preview && jump(t("settings-network-hidden-open"), "plus", () => join(wifi.device))}
              </>
            )}
            {!!known.length &&
              !preview &&
              jump(t("settings-network-known"), "wifi", () =>
                setDialog(() => () => (
                  <Dialog title={t("settings-network-known")} onClose={close}>
                    {scroll(
                      known.map((n) =>
                        row(
                          n.ssid,
                          !n.managed && (
                            <view class="gap-2 items-center">
                              {edit(n.connection)}
                              <Button label={t("settings-network-forget")} onClick={() => remove(n.connection, n.ssid)} />
                            </view>
                          ),
                        ),
                      ),
                    )}
                  </Dialog>
                )),
              )}
          </>
        )}
        {!hidden.includes("network/ethernet") &&
          wired.map((n) => (
            <Feature icon="ethernet-port" title={n.name} description={t("settings-network-link-" + n.state)}>
              {!preview && n.connection && edit(n.connection)}
              {!preview && n.state !== "unplugged" && (
                <Action
                  label={t(n.state === "connected" ? "settings-network-disconnect" : "settings-network-connect")}
                  op={n.state === "connected" ? "disconnect" : "activate"}
                  data={() => (n.state === "connected" ? n.device : { device: n.device, connection: n.connection })}
                />
              )}
            </Feature>
          ))}
        {!preview &&
          airplane &&
          !airplane.hardware &&
          row(
            t("settings-network-airplane"),
            <Switch label={t("settings-network-airplane")} checked={airplane.enabled} onChange={(on) => run("airplane", on)} />,
          )}
        {!hidden.includes("network/vpn") && (!preview || vpns.length > 0) && (
          <>
            {heading("settings-network-vpn")}
            {vpns.map((v) =>
              row(
                v.name,
                preview ? (
                  t("settings-network-link-" + v.state)
                ) : (
                  <view class="items-center gap-2">
                    {!v.managed && edit(v.connection)}
                    {!v.managed && v.withoutPresharedKey && (
                      <Button
                        label={t("settings-network-wireguard-add-preshared-key")}
                        onClick={() => preshared(v.connection)}
                      />
                    )}
                    {!v.managed && (
                      <Button label={t("settings-network-remove-action")} onClick={() => remove(v.connection, v.name)} />
                    )}
                    <Action
                      label={t(v.active ? "settings-network-disconnect" : "settings-network-connect")}
                      op={v.active ? "deactivate" : "activate"}
                      data={() => v.active || { connection: v.connection }}
                    />
                  </view>
                ),
              ),
            )}
            {!preview &&
              row(
                t("settings-network-vpn-add"),
                <view class="items-center gap-2">
                  <Button label={t("settings-network-wireguard")} onClick={wireguard} />
                  <Action label={t("settings-network-vpn-import")} op="import" />
                </view>,
              )}
          </>
        )}
        {!preview && !hidden.includes("network/firewall") && jump(t("settings-page-firewall"), "shield", firewall)}
      </>
    );
  };
}
