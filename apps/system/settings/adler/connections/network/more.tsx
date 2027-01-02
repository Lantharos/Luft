import { NavTile, openDialog, t, Tiles, ToggleTile } from "@lantharos/kontur";
import { computer, network, setAirplaneMode } from "../../commands";
import { activeTint, tint } from "../../shared/tints";
import { allowedPath } from "../../shell/visibility";
import { wiredName, type Current } from "./current";
import { firewall } from "./firewall";
import { connectionDetails, speed } from "./profile/details";
import { proxy, proxySummary } from "./proxy";
import { vpns } from "./vpn";
import { Known, knownNetworks } from "./wifi/known";

function vpnSummary() {
  const all = network()?.vpns ?? [];
  return (
    all.find(({ active }) => active)?.name ?? t(all.length ? "settings-network-vpn-off" : "settings-network-vpn-none")
  );
}

function firewallSummary({ guarded }: Current) {
  const network = guarded();
  if (!network) return t("settings-network-firewall-offline");
  const kind = network.networkType === "home" ? "home" : "public";
  return t(`settings-network-firewall-summary-${kind}`, { network: network.name });
}

/** What else there is to a network, each in a dialog of its own. */
export function More({ current, editProfile }: { current: Current; editProfile: (path: string) => void }) {
  const { preview } = computer();
  const plate = tint(activeTint());
  return () => {
    const { airplane, vpns: saved, wired } = network()!;
    const wires = allowedPath("network/ethernet") ? wired : [];
    return (
      <Tiles fill>
        {[
          allowedPath("network/vpn") && (!preview || saved.length > 0) && (
            <NavTile
              plate={plate}
              icon="shield"
              label={t("settings-network-vpn")}
              value={vpnSummary}
              onClick={() => vpns(editProfile)}
            />
          ),
          !preview && allowedPath("network/firewall") && (
            <NavTile
              plate={plate}
              icon="brick-wall-shield"
              label={t("settings-page-firewall")}
              value={() => firewallSummary(current)}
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
              label={wiredName(link)}
              value={
                link.state === "connected" && link.speed
                  ? t("settings-network-wired-connected", { speed: speed(link.speed) })
                  : t(`settings-network-link-${link.state}`)
              }
              onClick={() => connectionDetails(editProfile, link.device, wiredName(link))}
            />
          )),
          !preview && knownNetworks().length > 0 && (
            <NavTile
              plate={plate}
              icon="history"
              label={t("settings-network-known")}
              value={String(knownNetworks().length)}
              onClick={() => openDialog((close) => <Known close={close} editProfile={editProfile} />)}
            />
          ),
          !preview && airplane && (
            <ToggleTile
              icon="plane"
              label={t("settings-network-airplane")}
              detail={airplane.hardware && t("settings-network-airplane-hardware")}
              checked={() => airplane.enabled || airplane.hardware}
              disabled={airplane.hardware}
              onChange={(on) => void setAirplaneMode(on)}
            />
          ),
        ]}
      </Tiles>
    );
  };
}
