import { join } from "./network/wifi";
import { wireguard, preshared } from "./network/vpn";
import { editProfile } from "./network/profile";
import { firewall } from "./network/firewall";
import { Traffic } from "../visual/traffic";
import { NavTile } from "../visual/navigation";
import { createEffect, createMemo, feed, type Child } from "@lantharos/adler";
import { Button, Dialog, Switch, t, Spinner, IconButton } from "@luft/porcelain";
import type { Network, Failure } from "../../src/lib/bindings";
import { heading, row } from "../controls";
import { computer, Feature, setDialog, jump, info } from "../sections/shared";
import { Action, loading, close, confirm, run, scroll, message } from "./common";

export function Connections({ proxy }: { proxy: () => Child }) {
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
  const current = createMemo(() => {
    const data = status();
    if (!data) return;
    const wired = !hidden.includes("network/ethernet") && data.wired.find((n) => n.state === "connected");
    if (wired) return { name: wired.name, device: wired.device, details: wired.details };
    const wifi = data.wifi;
    const network = !hidden.includes("network/wifi") && wifi?.networks.find((n) => n.state === "connected");
    if (wifi && network) return { name: network.ssid, device: wifi.device, details: network.details };
  });
  const device = createMemo(() => current()?.device);
  const overview = () => {
    const path = device();
    if (!path) return;
    return (
      <view class="flex-wrap items-center gap-4 p-5 rounded-[18px] mb-3 bg-raised">
        <view class="grow min-w-0 w-0 flex-col gap-2" style={{ minWidth: 174 }}>
          <view class="text-sm text-muted">{t("settings-network-link-connected")}</view>
          <view class="text-[24px] font-semibold truncate">{() => current()?.name}</view>
          <view class="text-sm text-muted tabular-nums truncate">
            {() => current()?.details?.ipv4[0] ?? current()?.details?.ipv6[0]}
          </view>
        </view>
        {!preview && (
          <view class="grow w-0 h-[110px] flex-col" style={{ minWidth: 214 }}>
            <Traffic device={path} />
          </view>
        )}
      </view>
    );
  };
  const connections = () => {
    const data = status();
    if (data === undefined) return loading();
    if (!data)
      return (
        <>
          <Feature title={t("settings-adler-network-unavailable")} icon="wifi" />
          <view>{proxy()}</view>
        </>
      );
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
                {!preview && jump(t("settings-network-hidden-open"), () => join(wifi.device))}
              </>
            )}
            {!!known.length &&
              !preview &&
              jump(t("settings-network-known"), () =>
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
        {!preview &&
          airplane &&
          !airplane.hardware &&
          row(
            t("settings-network-airplane"),
            <Switch label={t("settings-network-airplane")} checked={airplane.enabled} onChange={(on) => run("airplane", on)} />,
          )}
        <view class="gap-2 flex-wrap mt-3">
          {!hidden.includes("network/vpn") && (!preview || vpns.length > 0) && (
            <NavTile
              title={t("settings-network-vpn")}
              icon="shield"
              value={
                vpns.find((v) => v.active)?.name ?? t(vpns.length ? "settings-network-vpn-off" : "settings-network-vpn-none")
              }
              onClick={() =>
                setDialog(() => () => (
                  <Dialog title={t("settings-network-vpn")} onClose={close} width={620}>
                    {scroll(
                      <>
                        {() =>
                          status()?.vpns.map((v) =>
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
                                    <Button
                                      label={t("settings-network-remove-action")}
                                      onClick={() => remove(v.connection, v.name)}
                                    />
                                  )}
                                  <Action
                                    label={t(v.active ? "settings-network-disconnect" : "settings-network-connect")}
                                    op={v.active ? "deactivate" : "activate"}
                                    data={() => v.active || { connection: v.connection }}
                                  />
                                </view>
                              ),
                            ),
                          )
                        }
                        {!preview &&
                          row(
                            t("settings-network-vpn-add"),
                            <view class="items-center gap-2">
                              <Button label={t("settings-network-wireguard")} onClick={wireguard} />
                              <Action label={t("settings-network-vpn-import")} op="import" />
                            </view>,
                          )}
                      </>,
                      Math.min(340, 76 * (vpns.length + 1)),
                    )}
                  </Dialog>
                ))
              }
            />
          )}
          {!preview && !hidden.includes("network/firewall") && (
            <NavTile title={t("settings-page-firewall")} icon="brick-wall-shield" onClick={firewall} />
          )}
          {proxy()}
          {!hidden.includes("network/ethernet") &&
            wired.map((link) => (
              <NavTile
                title={link.name}
                icon={link.phone ? "smartphone" : "ethernet-port"}
                value={t("settings-network-link-" + link.state)}
                onClick={() =>
                  setDialog(() => () => (
                    <Dialog title={link.name} onClose={close}>
                      {() => {
                        const n = status()?.wired.find((n) => n.device === link.device);
                        if (!n) return <view class="text-muted">{t("settings-network-link-unplugged")}</view>;
                        const details = n.details;
                        return (
                          <>
                            <view class="text-muted">{t("settings-network-link-" + n.state)}</view>
                            {details && (
                              <>
                                {!!details.ipv4.length && info("settings-network-detail-ipv4", details.ipv4.join(", "))}
                                {!!details.ipv6.length && info("settings-network-detail-ipv6", details.ipv6.join(", "))}
                                {details.gateway && info("settings-network-detail-router", details.gateway)}
                                {!!details.dns.length && info("settings-network-detail-dns", details.dns.join(", "))}
                                {details.mac && info("settings-network-detail-mac", details.mac)}
                              </>
                            )}
                            {!preview &&
                              n.connection &&
                              jump(t("settings-network-connection-settings"), () => editProfile(n.connection!))}
                            {!preview && n.state !== "unplugged" && (
                              <view class="justify-end">
                                <Action
                                  label={t(
                                    n.state === "connected" ? "settings-network-disconnect" : "settings-network-connect",
                                  )}
                                  op={n.state === "connected" ? "disconnect" : "activate"}
                                  data={() =>
                                    n.state === "connected" ? n.device : { device: n.device, connection: n.connection }
                                  }
                                />
                              </view>
                            )}
                          </>
                        );
                      }}
                    </Dialog>
                  ))
                }
              />
            ))}
        </view>
      </>
    );
  };
  return (
    <>
      {overview}
      {connections}
    </>
  );
}
