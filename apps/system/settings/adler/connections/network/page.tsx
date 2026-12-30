import { createEffect, createMemo, createSignal, feed, untrack } from "@lantharos/adler";
import {
  Button,
  Dialog,
  dialogOpen,
  Empty,
  Group,
  IconButton,
  Loading,
  NavTile,
  openDialog,
  Row,
  Section,
  Sections,
  Spinner,
  Switch,
  t,
  Tiles,
  ToggleTile,
} from "@luft/kontur";
import { signalLevel } from "@luft/network/signal";
import { run } from "../../shared/bridge";
import { Action, message } from "../../shared/dialogs";
import { Header } from "../../shared/header";
import { onSection } from "../../shell/launch";
import type { Navigation } from "../../pages";
import { computer } from "../../shared/system";
import type { Failure, Firewall, Network, WifiNetwork, Wired } from "../../shared/types";
import { allowedPath } from "../../shell/visibility";
import { activeTint, tint } from "../../shared/tints";
import { RouterPicture } from "../pictures";
import { channelOf } from "./channel";
import { connectionDetails, SignalBars, speed } from "./details";
import { firewall } from "./firewall";
import { Post } from "./post";
import { proxy, proxySummary } from "./proxy";
import { Traffic } from "./traffic";
import { removeConnection, vpns } from "./vpn";
import { join } from "./wifi";

const reach = { excellent: 3, good: 3, ok: 2, weak: 1, none: 0 };
const signals = { excellent: "excellent", good: "good", ok: "fair", weak: "weak", none: "weak" };

function wiredName(link: Wired, wired: Wired[]) {
  if (link.phone) return link.name || t("settings-network-phone");
  return wired.filter(({ phone }) => !phone).length > 1
    ? t("settings-network-ethernet-named", { name: link.name })
    : t("settings-network-ethernet");
}

function Fact({ value, id }: { value: string; id: string }) {
  return (
    <view class="flex-col gap-0.5">
      <view class="text-label font-semibold">{value}</view>
      <view class="text-caption text-muted">{t("settings-network-detail-" + id)}</view>
    </view>
  );
}

function Known({ close, editProfile }: { close: () => void; editProfile: (path: string) => void }) {
  const status = feed<Network | null>("settings.network");
  return (
    <Dialog title={t("settings-network-known")} size="medium" onClose={close}>
      <Group>
        {() =>
          status()?.known.map(({ ssid, connection, managed }) => (
            <Row label={ssid}>
              {!managed && (
                <>
                  <IconButton
                    icon="settings"
                    label={t("settings-network-connection-settings")}
                    onClick={() => editProfile(connection)}
                  />
                  <IconButton
                    icon="trash-2"
                    label={t("settings-network-forget")}
                    onClick={() => removeConnection(connection, ssid)}
                  />
                </>
              )}
            </Row>
          ))
        }
      </Group>
    </Dialog>
  );
}

export function NetworkPage({ editProfile }: Navigation) {
  const status = feed<Network | null>("settings.network");
  const failed = feed<Failure>("settings.network.failed");
  const { preview } = computer();
  const wifiAllowed = allowedPath("network/wifi");
  const wifi = createMemo(() => (wifiAllowed ? status()?.wifi : undefined));
  const wifiOn = createMemo(() => !!wifi()?.enabled);
  const wireless = createMemo(() => status()?.wifi?.networks.find(({ state }) => state === "connected"));
  const wired = createMemo(() => (wireless() ? undefined : status()?.wired.find(({ state }) => state === "connected")));
  const device = createMemo(() => (wireless() ? status()?.wifi?.device : wired()?.device));
  const profile = createMemo(() => wireless()?.saved ?? wired()?.connection);
  const [rules, setRules] = createSignal<Firewall | null>(null);
  const guarded = () => rules()?.networks[0];
  const reload = () => run<Firewall | null>("firewall", undefined, setRules, undefined, () => setRules(null));

  let seen = untrack(failed);
  createEffect(() => {
    const problem = failed();
    if (!problem || problem === seen) return;
    seen = problem;
    const radio = untrack(wifi);
    const target = radio?.networks.find(({ ssid }) => ssid === problem.name);
    if (problem.reason === "password" && radio && target) join(radio.device, target);
    else message(t("settings-network-connect-failed"), problem.name);
  });
  if (!preview && (allowedPath("network/firewall") || allowedPath("post")))
    createEffect(() => {
      if (!profile()) setRules(null);
      else if (!dialogOpen()) reload();
    });

  const details = (link: Wired) => connectionDetails(editProfile, link.device, wiredName(link, status()!.wired));
  const title = () => {
    const link = wired();
    if (link) return wiredName(link, status()!.wired);
    return (
      wireless()?.ssid ??
      t(status()?.wifi?.enabled === false ? "settings-network-wifi-off" : "settings-network-not-connected")
    );
  };
  const summary = () => {
    const network = wireless();
    const link = wired();
    if (network)
      return t("settings-network-link-connected") + " · " + t("settings-network-security-" + network.security);
    if (link)
      return link.speed
        ? t("settings-network-wired-connected", { speed: speed(link.speed) })
        : t("settings-network-link-connected");
    return wifi()?.hardwareEnabled === false && t("settings-network-wifi-hardware-off");
  };
  const showDetails = () => {
    const network = wireless();
    if (network) connectionDetails(editProfile, device()!, network.ssid, network.ssid);
    else details(wired()!);
  };

  const waves = () => {
    const network = wireless();
    return network ? reach[signalLevel(network.strength)] : 0;
  };
  const overview = (
    <Header
      picture={<RouterPicture wired={() => !!wired()} strength={waves} />}
      title={title}
      detail={summary}
      action={
        <>
          {() =>
            device() &&
            allowedPath(wireless() ? "network/wifi" : "network/ethernet") && (
              <Button label={t("settings-network-details")} onClick={showDetails} />
            )
          }
          {() =>
            !preview &&
            wifi()?.hardwareEnabled && (
              <Switch label={t("settings-network-wifi")} checked={wifiOn} onChange={(on) => run("wifi", on)} />
            )
          }
        </>
      }
    />
  );
  const traffic = () =>
    device() && (
      <view class="p-5 rounded-group bg-raised">
        <Traffic
          device={device()!}
          stats={() => {
            const network = wireless();
            const rate = wired()?.speed;
            if (network)
              return (
                <Fact id="signal" value={t("settings-network-signal-" + signals[signalLevel(network.strength)])} />
              );
            return rate && <Fact id="speed" value={speed(rate)} />;
          }}
          band={() => {
            const frequency = wireless()?.radio?.frequency;
            return (
              frequency && (
                <Fact id="band" value={t("settings-network-radio-band", { band: channelOf(frequency).band })} />
              )
            );
          }}
        />
      </view>
    );

  const connect = (network: WifiNetwork) => {
    const radio = wifi()!.device;
    if (network.saved) run("activate", { device: radio, connection: network.saved });
    else join(radio, network);
  };
  const nearby = () => {
    const known = status()!.known;
    return wifi()?.networks.map((network) => {
      const { ssid, state, saved, strength } = network;
      const editable = !preview && saved && known.some(({ connection, managed }) => connection === saved && !managed);
      const connected = state === "connected";
      return (
        <Row
          icon="wifi"
          label={ssid}
          detail={connected && t("settings-network-link-connected")}
          disabled={preview}
          onClick={() => (connected ? showDetails() : state !== "connecting" && connect(network))}
        >
          {state === "connecting" && <Spinner />}
          {editable && (
            <IconButton
              icon="settings"
              label={t("settings-network-wifi-settings")}
              onClick={() => editProfile(saved)}
            />
          )}
          <SignalBars strength={strength} />
        </Row>
      );
    });
  };
  const wifiSection = () =>
    wifi() && (
      <Section
        title={t("settings-network-wifi")}
        action={() =>
          wifiOn() && !preview && <Action op="scan" label={t("settings-scan")} data={() => wifi()!.device} />
        }
      >
        <Group>
          {() => wifiOn() && nearby()}
          {() =>
            wifiOn() &&
            !preview && (
              <Row icon="plus" label={t("settings-network-hidden-open")} onClick={() => join(wifi()!.device)} />
            )
          }
        </Group>
      </Section>
    );

  const vpn = () => vpns(editProfile);
  const vpnSummary = () => {
    const all = status()?.vpns ?? [];
    return (
      all.find(({ active }) => active)?.name ?? t(all.length ? "settings-network-vpn-off" : "settings-network-vpn-none")
    );
  };
  const firewallSummary = () => {
    const network = guarded();
    const kind = network?.networkType === "home" ? "home" : "public";
    return network
      ? t("settings-network-firewall-summary-" + kind, { network: network.name })
      : t("settings-network-firewall-offline");
  };
  const plate = tint(activeTint());
  const more = () => {
    const mode = status()!.airplane;
    const wires = allowedPath("network/ethernet") ? status()!.wired : [];
    return (
      <Tiles fill>
        {[
          allowedPath("network/vpn") && (!preview || status()!.vpns.length > 0) && (
            <NavTile plate={plate} icon="shield" label={t("settings-network-vpn")} value={vpnSummary} onClick={vpn} />
          ),
          !preview && allowedPath("network/firewall") && (
            <NavTile
              plate={plate}
              icon="brick-wall-shield"
              label={t("settings-page-firewall")}
              value={firewallSummary}
              onClick={firewall}
            />
          ),
          allowedPath("network/proxy") && (
            <NavTile
              plate={plate}
              icon="globe"
              label={t("settings-network-proxy")}
              value={proxySummary}
              onClick={proxy}
            />
          ),
          ...wires.map((link) => (
            <NavTile
              plate={plate}
              icon={link.phone ? "smartphone" : "ethernet-port"}
              label={wiredName(link, wires)}
              value={
                link.state === "connected" && link.speed
                  ? t("settings-network-wired-connected", { speed: speed(link.speed) })
                  : t("settings-network-link-" + link.state)
              }
              onClick={() => details(link)}
            />
          )),
          wifi() && !preview && status()!.known.length > 0 && (
            <NavTile
              plate={plate}
              icon="history"
              label={t("settings-network-known")}
              value={String(status()!.known.length)}
              onClick={() => openDialog((close) => <Known close={close} editProfile={editProfile} />)}
            />
          ),
          !preview && mode && (
            <ToggleTile
              icon="plane"
              label={t("settings-network-airplane")}
              detail={mode.hardware && t("settings-network-airplane-hardware")}
              checked={() => mode.enabled || mode.hardware}
              disabled={mode.hardware}
              onChange={(on) => run("airplane", on)}
            />
          ),
        ]}
      </Tiles>
    );
  };
  onSection("network/proxy", proxy);
  if (!preview) onSection("network/firewall", firewall);
  onSection("network/vpn", vpn);
  const found = createMemo(() => (status() === undefined ? undefined : !!status()));
  createEffect(() => {
    if (!found()) return;
    const links = untrack(() => status()!.wired);
    if (links.length)
      onSection("network/ethernet", () => details(links.find(({ state }) => state === "connected") ?? links[0]!));
  });

  return () => {
    if (found() === undefined) return <Loading label={t("settings-page-network")} />;
    if (!found()) return <Empty icon="wifi" title={t("settings-network-unavailable")} />;
    return (
      <Sections>
        <view class="flex-col gap-3">
          {overview}
          {traffic}
        </view>
        {wifiSection}
        {more}
        {allowedPath("post") && <Post network={guarded} reload={reload} />}
      </Sections>
    );
  };
}
