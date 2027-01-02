import { copyText, createMemo, type Accessor } from "@lantharos/adler";
import { colors, FigureTile, IconButton, t, Tiles, type IconName } from "@lantharos/kontur";
import { count, linkSpeed, networkRate, size } from "../format.ts";
import { byId, latest } from "../monitor/monitor.ts";
import type { NetworkInfo, NetworkSample, Tick } from "../monitor/types.ts";
import { Hero } from "./parts/hero.tsx";
import type { Resource } from "./resource.ts";

const FLOOR = 64_000;
const icons: Partial<Record<NetworkInfo["kind"], IconName>> = {
  wifi: "wifi",
  ethernet: "ethernet-port",
  vpn: "shield",
  mobile: "radio-tower",
};

function Addresses({ all }: { all: Accessor<string[]> }) {
  return () =>
    all().length > 0 && (
      <view class="flex-col rounded-group bg-raised pl-4 pr-2 pt-3 pb-2">
        <view class="text-body font-medium pb-1">{t("barometer-network-addresses")}</view>
        {all().map((address) => (
          <view class="items-center gap-2">
            <view class="grow min-w-0 text-body font-mono text-muted truncate">{address}</view>
            <IconButton icon="copy" size={15} label={t("ui-edit-copy")} onClick={() => copyText(address)} />
          </view>
        ))}
      </view>
    );
}

function Page({ info }: { info: NetworkInfo }) {
  const of = (pick: (sample: NetworkSample) => number) => (tick: Tick) => {
    const sample = byId(tick.networks, info.id);
    return sample && pick(sample);
  };
  const now = () => byId(latest()?.networks, info.id);
  const link = () => now()?.link;
  return (
    <view class="flex-col gap-2">
      <Hero
        label={t("barometer-network-traffic")}
        name={() =>
          link() ? t(link()!.connected ? "barometer-network-connected" : "barometer-network-disconnected") : ""
        }
        figures={[
          {
            value: () => networkRate(now()?.received ?? 0),
            label: t("barometer-network-downloading"),
            color: colors.accent,
          },
          { value: () => networkRate(now()?.sent ?? 0), label: t("barometer-network-uploading"), color: colors.muted },
        ]}
        lines={[{ value: of(({ received }) => received) }, { value: of(({ sent }) => sent), color: colors.muted }]}
        floor={FLOOR}
      />
      <Tiles columns={3} narrowest={170}>
        <FigureTile
          icon="arrow-down"
          label={t("barometer-network-downloaded")}
          value={() => size(now()?.receivedTotal ?? 0)}
          detail={t("barometer-since-startup")}
        />
        <FigureTile
          icon="arrow-up"
          label={t("barometer-network-uploaded")}
          value={() => size(now()?.sentTotal ?? 0)}
          detail={t("barometer-since-startup")}
        />
        {() =>
          link()?.signal != null ? (
            <FigureTile
              icon="wifi"
              label={t("barometer-network-signal")}
              value={() => `${count(link()?.signal ?? 0)} dBm`}
            />
          ) : (
            <FigureTile
              icon="cable"
              label={t("barometer-network-link-speed")}
              value={() => (link()?.speed ? linkSpeed(link()!.speed!) : "–")}
            />
          )
        }
      </Tiles>
      <Addresses all={createMemo(() => link()?.addresses ?? [])} />
    </view>
  );
}

export const network = (info: NetworkInfo): Resource => ({
  id: info.id,
  title: t(`barometer-network-kind-${info.kind}`),
  icon: icons[info.kind] ?? "network",
  summary: ({ networks }) => {
    const now = byId(networks, info.id);
    return now ? `↓ ${networkRate(now.received)}` : "–";
  },
  history: {
    lines: [
      { value: ({ networks }) => byId(networks, info.id)?.received },
      { value: ({ networks }) => byId(networks, info.id)?.sent, color: colors.muted },
    ],
    floor: FLOOR,
  },
  page: () => <Page info={info} />,
  facts: () => {
    const link = byId(latest()?.networks, info.id)?.link;
    return [
      [t("barometer-network-mac"), info.mac],
      [t("barometer-network-adapter"), info.model],
      [t("barometer-manufacturer"), info.vendor],
      [t("barometer-driver"), info.driver],
      [t("barometer-network-interface"), info.name],
      [t("barometer-network-mtu"), link?.mtu && String(link.mtu)],
    ];
  },
});
