import { copyText, createSignal, type Child } from "@lantharos/adler";
import { feed } from "@lantharos/adler/shell";
import {
  Button,
  colors,
  Dialog,
  formats,
  Group,
  Icon,
  IconButton,
  openDialog,
  percentPoints,
  Row,
  t,
  ValueRow,
  type IconName,
} from "@lantharos/kontur";
import { Action } from "../../../shared/dialogs";
import { computer } from "../../../shared/system";
import type { Details, Network, WifiNetwork, Wired } from "../../types";
import { tint } from "../../../shared/tints";
import { channelOf } from "./channel";

const BARS = [10, 35, 60, 80];

export function speed(value: number) {
  return new Intl.NumberFormat(formats(), {
    style: "unit",
    unit: value >= 1000 ? "gigabit-per-second" : "megabit-per-second",
  }).format(value >= 1000 ? value / 1000 : value);
}

function Addresses({ title, values }: { title: string; values: string[] }) {
  const show = () =>
    openDialog((close) => {
      const [copied, mark] = createSignal("");
      return (
        <Dialog title={title} size="medium" onClose={close}>
          <Group>
            {values.map((value) => (
              <Row label={value}>
                {() => (
                  <IconButton
                    icon={copied() === value ? "check" : "copy"}
                    label={t("settings-copy-label", { text: value })}
                    onClick={() => {
                      copyText(value);
                      mark(value);
                    }}
                  />
                )}
              </Row>
            ))}
          </Group>
        </Dialog>
      );
    });
  return (
    <view
      class="items-center gap-1 h-7 px-3 rounded-full bg-control hover:bg-controlHover"
      style={{ maxWidth: "100%" }}
      onClick={show}
      accessibility={{ role: "button", label: title + " " + values.join(", ") }}
    >
      <view class="min-w-0 truncate text-caption">{values[0]}</view>
      {values.length > 1 && (
        <view class="shrink-0 text-caption text-muted">{t("settings-chips-more", { count: values.length - 1 })}</view>
      )}
    </view>
  );
}

function Route({ ipv4, ipv6, gateway, dns }: Details) {
  const route: { icon: IconName; title: string; values: string[] }[] = [
    { icon: "laptop", title: t("settings-network-this-computer"), values: ipv4.length ? ipv4 : ipv6 },
    { icon: "radio-tower", title: t("settings-network-detail-router"), values: gateway ? [gateway] : [] },
    { icon: "globe", title: t("settings-network-detail-dns"), values: dns },
  ];
  const stops = route.filter(({ values }) => values.length);
  return (
    stops.length > 0 && (
      <view class="items-start rounded-group p-4 bg-raised">
        {stops.map(({ icon, title, values }, i) => (
          <>
            {i > 0 && (
              <view class="w-9 mt-6 gap-1 shrink-0">
                {[0, 1, 2, 3].map(() => (
                  <view class="h-0.5 grow bg-selected rounded-full" />
                ))}
              </view>
            )}
            <view class="flex-col gap-1.5 grow w-0 items-center">
              <view
                class="size-12 rounded-group mb-1 items-center justify-center"
                style={{ background: i === 0 ? tint("connections") : colors.control }}
              >
                <Icon name={icon} size={22} color={i === 0 ? "#ffffff" : colors.soft} />
              </view>
              <Addresses title={title} values={values} />
              <view class="text-caption text-muted">{title}</view>
            </view>
          </>
        ))}
      </view>
    )
  );
}

export function SignalBars({ strength }: { strength: number }) {
  return (
    <view class="items-end gap-[3px]" accessibility={{ role: "label", label: percentPoints(strength) }}>
      {BARS.map((step, i) => (
        <view
          class="w-1 rounded-full"
          style={{ height: 5 + i * 3.5, background: strength >= step ? colors.text : colors.selected }}
        />
      ))}
    </view>
  );
}

function facts(link: WifiNetwork | Wired) {
  const { details } = link;
  const rows: Child[] = [];
  const fact = (id: string, value: string) => rows.push(<ValueRow label={t("settings-network-detail-" + id)} value={value} />);
  if ("strength" in link) {
    const { strength, radio } = link;
    rows.push(
      <Row label={t("settings-network-detail-signal")}>
        <view class="text-body text-muted">{percentPoints(strength)}</view>
        <SignalBars strength={strength} />
      </Row>,
    );
    if (radio) {
      const { band, channel } = channelOf(radio.frequency);
      fact("band", new Intl.NumberFormat(formats()).format(band) + " " + t("settings-network-band-channel", { channel }));
      if (radio.bssid) fact("access-point", radio.bssid);
    }
  }
  const rate = "speed" in link ? link.speed : link.radio?.bitrate;
  if (rate) fact("speed", speed(rate));
  if (details?.ipv4.length && details.ipv6.length) {
    const title = t("settings-network-detail-ipv6");
    rows.push(
      <Row label={title}>
        <Addresses title={title} values={details.ipv6} />
      </Row>,
    );
  }
  if (details?.mac) fact("mac", details.mac);
  return rows;
}

export function connectionDetails(editProfile: (path: string) => void, device: string, title: string, ssid?: string) {
  const status = feed<Network | null>("settings.network");
  const { preview } = computer();
  const find = () => {
    const network = status();
    if (ssid === undefined) return network?.wired.find((link) => link.device === device);
    return network?.wifi?.device === device ? network.wifi.networks.find((link) => link.ssid === ssid) : undefined;
  };
  openDialog((close) => {
    const actions = () => {
      const link = find();
      if (preview || !link) return;
      const connected = link.state === "connected";
      const profile = "saved" in link ? link.saved : link.connection;
      const { known, knownWired } = status()!;
      const managed = [...known, ...knownWired].some(({ connection, managed }) => connection === profile && managed);
      return (
        <view class="items-center gap-2">
          {profile && !managed && <Button label={t("settings-network-edit")} onClick={() => editProfile(profile)} />}
          {link.state !== "unplugged" && (ssid === undefined || connected || profile) && (
            <Action
              primary={!connected}
              label={t(connected ? "settings-network-disconnect" : "settings-network-connect")}
              op={connected ? "disconnect" : "activate"}
              data={() => (connected ? device : { device, connection: profile })}
            />
          )}
        </view>
      );
    };
    return (
      <Dialog title={title} size="large" onClose={close} actions={actions}>
        {() => {
          const link = find();
          if (!link) return <view class="text-body text-muted">{t("settings-network-link-unplugged")}</view>;
          const rows = facts(link);
          return (
            <>
              {link.state !== "connected" && (
                <view class="text-body text-muted">{t("settings-network-link-" + link.state)}</view>
              )}
              {link.state === "connected" && link.details && <Route {...link.details} />}
              {rows.length > 0 && <Group>{rows}</Group>}
            </>
          );
        }}
      </Dialog>
    );
  });
}
