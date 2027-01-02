import { createEffect, createMemo, untrack } from "@lantharos/adler";
import { Empty, Loading, Sections, showMessage, t } from "@lantharos/kontur";
import { computer, network, onNetworkFailed, readProfile, type WifiNetwork } from "../../commands";
import type { Navigation } from "../../pages";
import { onSection } from "../../shell/launch";
import { allowedPath } from "../../shell/visibility";
import { Route } from "../pictures";
import { createCurrent, wiredName } from "./current";
import { firewall } from "./firewall";
import { More } from "./more";
import { Overview, reach } from "./overview";
import { Post } from "./post";
import { connectionDetails } from "./profile/details";
import { proxy } from "./proxy";
import { vpns } from "./vpn";
import { Nearby } from "./wifi/nearby";
import { join, joining } from "./wifi/page";

/** Asks for a password that no longer works, keeping how a work or school network was set up. */
async function askAgain(device: string, network: WifiNetwork) {
  const problem = t("settings-network-wifi-saved-password-failed");
  if (network.security !== "enterprise" || !network.saved) return join(device, network, { problem });
  const { wireless } = await readProfile(network.saved);
  join(device, network, { problem, enterprise: wireless?.enterprise });
}

export function NetworkPage({ editProfile }: Navigation) {
  const { preview } = computer();
  const current = createCurrent();
  const { wifi, wired } = current;

  onNetworkFailed(({ path, name, reason }) => {
    if (joining() === path) return;
    const radio = wifi();
    const target = radio?.networks.find(({ ssid }) => ssid === name);
    if (reason === "password" && radio && target) void askAgain(radio.device, target);
    else showMessage(t("settings-network-connect-failed"), name);
  });

  onSection("network/proxy", proxy);
  if (!preview) onSection("network/firewall", firewall);
  onSection("network/vpn", () => vpns(editProfile));
  const found = createMemo(() => (network() === undefined ? undefined : !!network()));
  createEffect(() => {
    if (!found()) return;
    const links = untrack(() => network()!.wired);
    const link = links.find(({ state }) => state === "connected") ?? links[0];
    if (link) onSection("network/ethernet", () => connectionDetails(editProfile, link.device, wiredName(link)));
  });

  return () => {
    if (found() === undefined) return <Loading label={t("settings-page-network")} />;
    if (!found()) return <Empty icon="wifi" title={t("settings-network-unavailable")} />;
    return (
      <Sections>
        <view class="flex-col gap-3">
          <Route wired={() => !!wired()} strength={() => reach(current.wireless())} />
          <Overview current={current} editProfile={editProfile} />
        </view>
        {() => wifi() && <Nearby current={current} editProfile={editProfile} />}
        <More current={current} editProfile={editProfile} />
        {allowedPath("post") && <Post network={current.guarded} reload={current.reload} />}
      </Sections>
    );
  };
}
