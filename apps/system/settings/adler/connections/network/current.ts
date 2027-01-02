import { createEffect, createMemo, createResource, untrack } from "@lantharos/adler";
import { dialogOpen, t } from "@lantharos/kontur";
import { computer, network, readFirewall, type Wired } from "../../commands";
import { allowedPath } from "../../shell/visibility";

export function wiredName(link: Wired) {
  if (link.phone) return link.name || t("settings-network-phone");
  return network()!.wired.filter(({ phone }) => !phone).length > 1
    ? t("settings-network-ethernet-named", { name: link.name })
    : t("settings-network-ethernet");
}

/** What the computer is connected to, and what the firewall makes of it. */
export function createCurrent() {
  const wifiAllowed = allowedPath("network/wifi");
  const wifi = createMemo(() => (wifiAllowed ? network()?.wifi : undefined));
  const wireless = createMemo(() => network()?.wifi?.networks.find(({ state }) => state === "connected"));
  const wired = createMemo(() =>
    wireless() ? undefined : network()?.wired.find(({ state }) => state === "connected"),
  );
  const profile = createMemo(() => wireless()?.saved ?? wired()?.connection);
  const guards = !computer().preview && (allowedPath("network/firewall") || allowedPath("post"));
  const firewall = createResource(
    () => guards && profile(),
    () => readFirewall(),
  );
  const covered = createMemo(dialogOpen);
  let before = untrack(covered);
  createEffect(() => {
    if (before && !covered()) firewall.reload();
    before = covered();
  });
  return {
    wifi,
    wireless,
    wired,
    device: createMemo(() => (wireless() ? network()?.wifi?.device : wired()?.device)),
    /** The network the firewall decides about. */
    guarded: () => firewall()?.networks[0],
    reload: firewall.reload,
  };
}

export type Current = ReturnType<typeof createCurrent>;
