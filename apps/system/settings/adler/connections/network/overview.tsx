import { Button, Switch, t } from "@lantharos/kontur";
import { signalLevel } from "@luft/network";
import { computer, network, setWifi, type WifiNetwork } from "../../commands";
import { Header } from "../../shared/header";
import { allowedPath } from "../../shell/visibility";
import { wiredName, type Current } from "./current";
import { channelOf } from "./profile/channel";
import { connectionDetails, speed } from "./profile/details";
import { Traffic } from "./traffic";
import { secured } from "./wifi/page";

const REACH = { excellent: 3, good: 3, ok: 2, weak: 1, none: 0 };
const SIGNALS = { excellent: "excellent", good: "good", ok: "fair", weak: "weak", none: "weak" } as const;

/** How many waves of a network arrive here, of three. */
export const reach = (wireless?: WifiNetwork) => (wireless ? REACH[signalLevel(wireless.strength)] : 0);

export function showDetails({ wireless, wired, device }: Current, editProfile: (path: string) => void) {
  const radio = wireless();
  const link = wired();
  if (radio) connectionDetails(editProfile, device()!, radio.ssid, radio.ssid);
  else if (link) connectionDetails(editProfile, link.device, wiredName(link));
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <view class="flex-col gap-0.5">
      <view class="text-label font-semibold">{value}</view>
      <view class="text-caption text-muted">{label}</view>
    </view>
  );
}

function Flow({ device, wireless, wired }: Pick<Current, "wireless" | "wired"> & { device: string }) {
  return (
    <view class="p-5 rounded-group bg-raised">
      <Traffic
        device={device}
        stats={() => {
          const radio = wireless();
          const rate = wired()?.speed;
          if (radio)
            return (
              <Fact
                label={t("settings-network-detail-signal")}
                value={t(`settings-network-signal-${SIGNALS[signalLevel(radio.strength)]}`)}
              />
            );
          return rate && <Fact label={t("settings-network-detail-speed")} value={speed(rate)} />;
        }}
        band={() => {
          const frequency = wireless()?.radio?.frequency;
          return (
            frequency && (
              <Fact
                label={t("settings-network-detail-band")}
                value={t("settings-network-radio-band", { band: channelOf(frequency).band })}
              />
            )
          );
        }}
      />
    </view>
  );
}

/** What the computer is connected to, and how much goes through it. */
export function Overview({ current, editProfile }: { current: Current; editProfile: (path: string) => void }) {
  const { wifi, wireless, wired, device } = current;
  const title = () => {
    const link = wired();
    if (link) return wiredName(link);
    return (
      wireless()?.ssid ??
      t(network()?.wifi?.enabled === false ? "settings-network-wifi-off" : "settings-network-not-connected")
    );
  };
  const summary = () => {
    const radio = wireless();
    const link = wired();
    if (radio)
      return secured(radio.security)
        ? t("settings-network-link-connected") + " · " + t(`settings-network-security-${radio.security}`)
        : t("settings-network-link-connected");
    if (link)
      return link.speed
        ? t("settings-network-wired-connected", { speed: speed(link.speed) })
        : t("settings-network-link-connected");
    return wifi()?.hardwareEnabled === false && t("settings-network-wifi-hardware-off");
  };
  return (
    <>
      <Header
        title={title}
        detail={summary}
        action={
          <>
            {() =>
              device() &&
              allowedPath(wireless() ? "network/wifi" : "network/ethernet") && (
                <Button label={t("settings-network-details")} onClick={() => showDetails(current, editProfile)} />
              )
            }
            {() =>
              !computer().preview &&
              wifi()?.hardwareEnabled && (
                <Switch
                  label={t("settings-network-wifi")}
                  checked={() => !!wifi()?.enabled}
                  onChange={(on) => void setWifi(on)}
                />
              )
            }
          </>
        }
      />
      {() => device() && <Flow device={device()!} wireless={wireless} wired={wired} />}
    </>
  );
}
