import { copyText, createSignal, feed, type Child } from "@lantharos/adler";
import { Button, colors, Dialog, formats, Icon, IconButton, percentPoints, t } from "@luft/porcelain";
import type { Details, Network, WifiNetwork, Wired } from "../../../src/lib/bindings";
import { channelOf } from "../../../src/lib/panels/connections/network/channel";
import { Group, row, rowHeight } from "../../controls";
import { computer, dialog, info, setDialog } from "../../sections/shared";
import { tint } from "../../visual/tints";
import { Action, close, scroll } from "../common";
import { editProfile } from "./profile";

export function speed(value: number) {
  return new Intl.NumberFormat(formats, {
    style: "unit",
    unit: value >= 1000 ? "gigabit-per-second" : "megabit-per-second",
  }).format(value >= 1000 ? value / 1000 : value);
}

function addresses(title: string, values: string[]) {
  const show = () => {
    const previous = dialog();
    const back = () => setDialog(() => previous);
    setDialog(() => () => {
      const [copied, mark] = createSignal("");
      return (
        <Dialog title={title} width={556} onClose={back}>
          {scroll(
            values.map((value) => (
              <view class="h-10 items-center gap-2">
                <view class="grow min-w-0 text-sm">{value}</view>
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
              </view>
            )),
            Math.min(308, 52 * values.length),
          )}
        </Dialog>
      );
    });
  };
  return (
    <view
      class="items-center gap-1 h-7 px-2 rounded-full bg-hover hover:bg-selected"
      style={{ maxWidth: "100%" }}
      onClick={show}
      accessibility={{ role: "button", label: title + " " + values.join(", ") }}
    >
      <view class="min-w-0 truncate text-[12.5px]">{values[0]}</view>
      {values.length > 1 && (
        <view class="shrink-0 text-xs text-muted">{t("settings-chips-more", { count: values.length - 1 })}</view>
      )}
    </view>
  );
}

function route({ ipv4, ipv6, gateway, dns }: Details) {
  const stops = [
    { icon: "laptop", title: t("settings-network-this-computer"), values: ipv4.length ? ipv4 : ipv6 },
    { icon: "radio-tower", title: t("settings-network-detail-router"), values: gateway ? [gateway] : [] },
    { icon: "globe", title: t("settings-network-detail-dns"), values: dns },
  ].filter(({ values }) => values.length);
  if (!stops.length) return;
  return (
    <view class="items-start rounded-[18px] p-4 bg-raised">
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
              class="size-12 rounded-[15px] mb-1 items-center justify-center"
              style={{ background: i === 0 ? tint("connections") : colors.hover }}
            >
              <Icon name={icon} size={22} color={i === 0 ? "#ffffff" : colors.soft} />
            </view>
            {addresses(title, values)}
            <view class="text-[13px] text-muted">{title}</view>
          </view>
        </>
      ))}
    </view>
  );
}

function facts(link: WifiNetwork | Wired) {
  const details = link.details;
  const rows: Child[] = [];
  if ("strength" in link) {
    const { strength, radio } = link;
    rows.push(
      row(
        t("settings-network-detail-signal"),
        <view class="items-center gap-2">
          <view class="items-end gap-[3px]">
            {[10, 35, 60, 80].map((step, i) => (
              <view
                class="w-1 rounded-sm"
                style={{ height: 5 + i * 4, background: strength >= step ? colors.accent : colors.selected }}
              />
            ))}
          </view>
          <view class="text-sm text-muted">{percentPoints(strength)}</view>
        </view>,
      ),
    );
    if (radio) {
      const { band, channel } = channelOf(radio.frequency);
      rows.push(
        info(
          "settings-network-detail-band",
          new Intl.NumberFormat(formats).format(band) + " " + t("settings-network-band-channel", { channel }),
        ),
      );
      if (radio.bssid) rows.push(info("settings-network-detail-access-point", radio.bssid));
    }
  }
  const rate = "speed" in link ? link.speed : link.radio?.bitrate;
  if (rate) rows.push(info("settings-network-detail-speed", speed(rate)));
  if (details?.ipv4.length && details.ipv6.length) {
    const title = t("settings-network-detail-ipv6");
    rows.push(row(title, addresses(title, details.ipv6)));
  }
  if (details?.mac) rows.push(info("settings-network-detail-mac", details.mac));
  return rows;
}

export function connectionDetails(device: string, title: string, ssid?: string) {
  const status = feed<Network | null>("settings.network");
  const preview = computer().preview;
  setDialog(() => () => (
    <Dialog title={title} width={624} onClose={close}>
      {() => {
        const network = status();
        const link =
          ssid === undefined
            ? network?.wired.find((item) => item.device === device)
            : network?.wifi?.device === device && network.wifi.networks.find((item) => item.ssid === ssid);
        if (!link) return <view class="text-muted">{t("settings-network-link-unplugged")}</view>;
        const connected = link.state === "connected";
        const profile = "saved" in link ? link.saved : link.connection;
        const managed =
          ssid !== undefined && network?.known.some((item) => item.connection === profile && item.managed);
        const path = connected && link.details && route(link.details);
        const rows = facts(link);
        const height = (path ? 152 : 0) + (rows.length ? 8 + rows.length * rowHeight : 0);
        return (
          <>
            <view class="items-center gap-3">
              <view class="text-muted grow">{t("settings-network-link-" + link.state)}</view>
              {!preview && link.state !== "unplugged" && (ssid === undefined || connected || profile) && (
                <Action
                  label={t(connected ? "settings-network-disconnect" : "settings-network-connect")}
                  op={connected ? "disconnect" : "activate"}
                  data={() => (connected ? device : { device, connection: profile })}
                />
              )}
            </view>
            {height > 0 && scroll([path, rows.length > 0 && <Group>{rows}</Group>], height)}
            {!preview && profile && !managed && (
              <view class="justify-end">
                <Button label={t("settings-network-edit")} onClick={() => editProfile(profile)} />
              </view>
            )}
          </>
        );
      }}
    </Dialog>
  ));
}
