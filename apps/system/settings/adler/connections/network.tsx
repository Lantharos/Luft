import { Nearby } from "./network/post";
import { Pairs } from "../visual/pairs";
import { more } from "../sections/dashboard";
import { tint } from "../visual/tints";
import { signalLevel } from "../../../../../packages/web/network/bridge/signal";
import { join } from "./network/wifi";
import { wireguard, preshared } from "./network/vpn";
import { editProfile } from "./network/profile";
import { firewall } from "./network/firewall";
import { Traffic } from "../visual/traffic";
import { NavTile } from "../visual/navigation";
import { createEffect, createMemo, createSignal, feed, type Child } from "@lantharos/adler";
import { Button, Icon, Dialog, Switch, t, Spinner, IconButton, formats, percentPoints } from "@luft/porcelain";
import type { Network, Failure, Firewall, Wired } from "../../src/lib/bindings";
import { heading, row } from "../controls";
import { computer, Feature, dialog, setDialog, jump, info } from "../sections/shared";
import { Action, loading, close, confirm, run, scroll, message } from "./common";

export function Connections({ proxy, post, extras }: { proxy: () => Child; post: Child; extras: Child }) {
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
  const speed = (value: number) =>
    new Intl.NumberFormat(formats, {
      style: "unit",
      unit: value >= 1000 ? "gigabit-per-second" : "megabit-per-second",
    }).format(value >= 1000 ? value / 1000 : value);
  const wifi = createMemo(() => (hidden.includes("network/wifi") ? null : status()?.wifi));
  const wireless = createMemo(() => wifi()?.networks.find((n) => n.state === "connected"));
  const wired = createMemo(() =>
    wireless() || hidden.includes("network/ethernet") ? undefined : status()?.wired.find((n) => n.state === "connected"),
  );
  const device = createMemo(() => (wireless() ? wifi()?.device : wired()?.device));
  const profile = createMemo(() => wireless()?.saved ?? wired()?.connection);
  const [rules, setRules] = createSignal<Firewall | null>(null);
  const current = () => rules()?.networks[0];
  const reload = () => run<Firewall | null>("firewall", undefined, setRules, undefined, () => setRules(null));
  if (!preview && (!hidden.includes("network/firewall") || !hidden.includes("post")))
    createEffect(() => {
      const active = profile();
      if (!active) setRules(null);
      else if (!dialog()) reload();
    });
  const wiredTitle = (link: Wired) =>
    link.phone
      ? link.name || t("settings-network-phone")
      : (status()?.wired.filter((w) => !w.phone).length ?? 0) > 1
        ? t("settings-network-ethernet-named", { name: link.name })
        : t("settings-network-ethernet");
  const signal = () => {
    const labels = { excellent: "excellent", good: "good", ok: "fair", weak: "weak", none: "weak" };
    return t("settings-network-signal-" + labels[signalLevel(wireless()!.strength)]);
  };
  const available = createMemo(() => !!status());
  const overview = () =>
    available() && (
      <view class="flex-col gap-[18px] p-5 mb-7 rounded-[22px] bg-raised">
        <view class="items-center gap-5">
          <view
            class="size-[58px] items-center justify-center rounded-[16px] shrink-0"
            style={() => ({ background: tint("connections") })}
          >
            {() => <Icon name={wired() ? "ethernet-port" : "wifi"} size={30} color="#ffffff" />}
          </view>
          <view class="grow min-w-0 flex-col gap-0.5">
            <view class="text-[22px] font-semibold truncate">
              {() =>
                wireless()?.ssid ??
                (wired() ? wiredTitle(wired()!) : undefined) ??
                t(wifi()?.enabled === false ? "settings-network-wifi-off" : "settings-network-not-connected")
              }
            </view>
            <view class="text-sm text-muted truncate">
              {() =>
                wireless()
                  ? t("settings-network-link-connected") + " · " + t("settings-network-security-" + wireless()!.security)
                  : wired()
                    ? wired()!.speed
                      ? t("settings-network-wired-connected", { speed: speed(wired()!.speed!) })
                      : t("settings-network-link-connected")
                    : wifi()?.hardwareEnabled === false
                      ? t("settings-network-wifi-hardware-off")
                      : ""
              }
            </view>
          </view>
          {() =>
            !preview && profile() && <Button label={t("settings-network-details")} onClick={() => editProfile(profile()!)} />
          }
          {() =>
            !preview &&
            wifi()?.hardwareEnabled && (
              <Switch label={t("settings-network-wifi")} checked={() => !!wifi()?.enabled} onChange={(on) => run("wifi", on)} />
            )
          }
        </view>
        {() =>
          device() && (
            <Traffic
              device={device()!}
              band={() => {
                const frequency = wireless()?.radio?.frequency;
                return (
                  frequency && (
                    <view class="flex-col gap-0.5">
                      <view class="text-[17px] font-semibold">
                        {t("settings-network-radio-band", { band: frequency >= 5925 ? 6 : frequency >= 4900 ? 5 : 2.4 })}
                      </view>
                      <view class="text-[13px] text-muted">{t("settings-network-detail-band")}</view>
                    </view>
                  )
                );
              }}
              stats={() =>
                wireless() || wired()?.speed ? (
                  <view class="flex-col gap-0.5">
                    <view class="text-[17px] font-semibold">{wireless() ? signal() : speed(wired()!.speed!)}</view>
                    <view class="text-[13px] text-muted">
                      {t(wireless() ? "settings-network-detail-signal" : "settings-network-detail-speed")}
                    </view>
                  </view>
                ) : null
              }
            />
          )
        }
      </view>
    );
  const remove = (path: string, name: string) =>
    confirm(
      t("settings-network-remove-title", { name }),
      t("settings-network-remove-description"),
      t("settings-network-remove-action"),
      "remove",
      path,
    );
  const connections = () => {
    const data = status();
    if (data === undefined) return loading();
    if (!data)
      return (
        <>
          <Feature title={t("settings-network-unavailable")} icon="wifi" />
          <view>{proxy()}</view>
        </>
      );
    const { wifi, wired, vpns, known } = data;
    const edit = (path: string) => (
      <IconButton icon="settings" label={t("settings-network-connection-settings")} onClick={() => editProfile(path)} />
    );
    return (
      <>
        {wifi && !hidden.includes("network/wifi") && (
          <>
            {wifi.enabled && (
              <>
                <view class="items-center justify-between">
                  {heading("settings-network-known-in-range")}
                  {!preview && <Action op="scan" label={t("settings-scan")} data={() => wifi.device} />}
                </view>
                {wifi.networks.map((n) =>
                  row(
                    n.ssid,
                    <view class="items-center gap-3">
                      <view class="text-sm text-muted">{percentPoints(n.strength)}</view>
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
              </>
            )}
          </>
        )}
        <Pairs>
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
            <NavTile
              title={t("settings-page-firewall")}
              icon="brick-wall-shield"
              value={() => {
                const n = current();
                return (
                  n &&
                  t(
                    n.networkType === "home"
                      ? "settings-network-firewall-summary-home"
                      : "settings-network-firewall-summary-public",
                    { network: n.name },
                  )
                );
              }}
              onClick={firewall}
            />
          )}
          {proxy()}
          {!hidden.includes("network/ethernet") &&
            wired.map((link) => (
              <NavTile
                title={wiredTitle(link)}
                icon={link.phone ? "smartphone" : "ethernet-port"}
                value={
                  link.state === "connected" && link.speed
                    ? t("settings-network-wired-connected", { speed: speed(link.speed) })
                    : t("settings-network-link-" + link.state)
                }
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
        </Pairs>
      </>
    );
  };
  const advanced = () => {
    const { wifi, airplane, known } = status() ?? { wifi: null, airplane: null, known: [] };
    const edit = (path: string) => (
      <IconButton icon="settings" label={t("settings-network-connection-settings")} onClick={() => editProfile(path)} />
    );
    return (
      <>
        {!hidden.includes("network/wifi") &&
          !!known.length &&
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
        {!preview &&
          airplane &&
          row(
            t("settings-network-airplane"),
            airplane.hardware ? (
              t("settings-network-airplane-hardware")
            ) : (
              <Switch
                label={t("settings-network-airplane")}
                checked={airplane.enabled}
                onChange={(on) => run("airplane", on)}
              />
            ),
          )}

        {!preview &&
          wifi?.enabled &&
          !hidden.includes("network/wifi") &&
          jump(t("settings-network-hidden-open"), () => join(wifi.device))}
        {extras}
      </>
    );
  };
  return (
    <>
      {overview}
      {connections}
      {post}
      {!hidden.includes("post") && <Nearby network={current} reload={reload} />}
      {more("settings-network-more", () => (
        <view class="flex-col">{advanced}</view>
      ))}
    </>
  );
}
