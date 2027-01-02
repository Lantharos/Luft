import { createMemo, createSignal, onCleanup, untrack, type Child } from "@lantharos/adler";
import { Button, Empty, Loading, t, Tiles } from "@lantharos/kontur";
import { closeNetworks, networks, openNetworks, setWifi, type WifiNetwork } from "../../commands.ts";
import { askToJoin, showAll, signalIcon } from "../../dialogs/wifi.tsx";
import { Page } from "../../frame.tsx";
import { createTask } from "../../sample/app.ts";
import { next } from "../../state/flow.ts";
import {
  activate,
  cable,
  connecting,
  join,
  online,
  problemWith,
  Refused,
  secured,
  wifi,
} from "../../state/network.ts";
import { NetworkTile } from "./tile.tsx";

const SHOWN = 5;

function choose(network: WifiNetwork) {
  if (network.state !== "disconnected" || untrack(() => connecting(network))) return;
  if (network.saved)
    void activate(network).catch((error) => {
      if (error instanceof Refused && error.password) askToJoin(network);
    });
  else if (secured(network.security)) askToJoin(network);
  else void join({ ssid: network.ssid, security: network.security }).catch(() => {});
}

/** The networks with a tile, which keep their places while others come and go. */
function createPlaces() {
  let held: string[] = [];
  return createMemo(() => {
    const all = wifi()?.networks ?? [];
    const room = SHOWN - (cable() ? 1 : 0);
    const live = all.find(({ state }) => state !== "disconnected")?.ssid;
    const kept = held.filter((ssid) => all.some((network) => network.ssid === ssid));
    const fresh = all.map(({ ssid }) => ssid).filter((ssid) => !kept.includes(ssid));
    held = [...kept, ...fresh].slice(0, room);
    if (live && !held.includes(live)) held = [live, ...held.slice(0, room - 1)];
    return held.map((ssid) => all.find((network) => network.ssid === ssid)!);
  });
}

function Around() {
  const places = createPlaces();
  const count = createMemo(() => places().length);
  const place = (index: number) => {
    const at = () => places()[index]!;
    return (
      <NetworkTile
        icon={() => signalIcon(at().strength)}
        name={() => at().ssid}
        secured={() => secured(at().security)}
        lit={() => at().state === "connected"}
        busy={() => connecting(at())}
        problem={() => problemWith(at().ssid)}
        onClick={() => choose(untrack(at))}
      />
    );
  };
  return () =>
    count() || cable() ? (
      <Tiles columns={3} narrowest={180}>
        {[
          cable() && <NetworkTile icon={() => "cable"} name={() => t("setup-network-cable-short")} lit={() => true} />,
          ...Array.from({ length: count() }, (_, index) => place(index)),
          count() > 0 && (
            <NetworkTile
              icon={() => "ellipsis"}
              name={() => t("setup-network-more")}
              onClick={() => showAll(choose)}
            />
          ),
        ]}
      </Tiles>
    ) : (
      <Loading label={t("setup-network-looking")} />
    );
}

function TurnOn() {
  const { busy, run } = createTask(() => setWifi(true));
  return (
    <view class="items-center justify-center">
      <view style={{ width: 230 }}>
        <NetworkTile icon={() => "wifi"} name={() => t("setup-network-turn-on")} busy={busy} onClick={run} />
      </view>
    </view>
  );
}

/** The ways onto the internet from here. */
export function NetworkStep() {
  const [unavailable, giveUp] = createSignal(false);
  openNetworks().catch(() => giveUp(true));
  onCleanup(() => void closeNetworks());
  const standing = createMemo(() => {
    if (unavailable()) return "none";
    if (!networks()) return "looking";
    if (cable()) return "around";
    if (!wifi()) return "none";
    if (!wifi()!.hardwareEnabled) return "switch";
    return wifi()!.enabled ? "around" : "off";
  });
  const views: Record<ReturnType<typeof standing>, () => Child> = {
    looking: () => <Loading label={t("setup-network-looking")} />,
    none: () => <Empty icon="cable" title={t("setup-network-none")} />,
    switch: () => <Empty icon="wifi-zero" title={t("setup-network-switch")} />,
    off: TurnOn,
    around: Around,
  };
  return (
    <Page
      title={t("setup-network-title")}
      actions={() =>
        online() ? (
          <Button primary label={t("setup-continue")} onClick={next} />
        ) : (
          <Button label={t("setup-network-skip")} onClick={next} />
        )
      }
    >
      {() => views[standing()]()}
    </Page>
  );
}
