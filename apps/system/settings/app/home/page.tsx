import { createMemo } from "@lantharos/adler";
import { NavTile, t, Tiles, ToggleTile } from "@lantharos/kontur";
import { bluetooth, computer, network, setBluetooth, setWifi } from "../commands";
import { Traffic } from "../connections/network/traffic";
import type { Navigation } from "../pages";
import { Backdrop, wallpaperName } from "../personalization/wallpaper/current";
import { change, read } from "../shared/settings";
import { tint } from "../shared/tints";
import { allowedPath } from "../shell/visibility";
import { Card } from "./card";
import { connection, overview } from "./cards";

function Connection({ onClick }: { onClick: () => void }) {
  return () => {
    const { device, ...card } = connection();
    return (
      <Card large {...card} onClick={onClick}>
        {device && <Traffic device={device} />}
      </Card>
    );
  };
}

function Wallpaper({ onClick }: { onClick: () => void }) {
  return () => (
    <NavTile
      plate={tint("look")}
      icon="image"
      label={wallpaperName()}
      value={t(read("interface.color-scheme") === "prefer-dark" ? "settings-home-dark" : "settings-home-light")}
      picture={<Backdrop />}
      trailing={false}
      onClick={onClick}
    />
  );
}

export function Home({ open, visible }: Navigation) {
  const { preview } = computer();
  const wifi = createMemo(() => network()?.wifi);
  const adapter = createMemo(() => bluetooth()?.adapter);
  const cards = createMemo(() => overview().filter(({ id }) => visible(id)));
  const quick = () => [
    visible("network") && allowedPath("network/wifi") && wifi() && (
      <ToggleTile
        icon="wifi"
        label={t("settings-network-wifi")}
        checked={() => !!wifi()?.enabled}
        onChange={(on) => void setWifi(on)}
        disabled={preview || !wifi()?.hardwareEnabled}
      />
    ),
    visible("bluetooth") && adapter() && (
      <ToggleTile
        icon="bluetooth"
        label={t("settings-page-bluetooth")}
        checked={() => !!adapter()?.powered}
        onChange={(on) => void setBluetooth(on)}
        disabled={preview || !!adapter()?.blocked}
      />
    ),
    visible("display") && (
      <ToggleTile
        icon="sun"
        label={t("settings-display-night-light")}
        checked={() => read("night.enabled")}
        onChange={(on) => change({ "night.enabled": on })}
      />
    ),
    visible("sounds") && (
      <ToggleTile
        icon="bell-off"
        label={t("settings-home-do-not-disturb")}
        checked={() => !read("notifications.show-banners")}
        onChange={(on) => change({ "notifications.show-banners": !on })}
      />
    ),
  ];
  return (
    <view class="flex-col gap-2">
      <Tiles fill narrowest={300}>
        {visible("network") && <Connection onClick={() => open("network")} />}
        {visible("wallpaper") && <Wallpaper onClick={() => open("wallpaper")} />}
      </Tiles>
      {() => (
        <Tiles fill columns={4} narrowest={200}>
          {cards().map((card) => (
            <Card {...card} onClick={() => open(card.id === "updates" ? "system" : card.id)} />
          ))}
        </Tiles>
      )}
      {() => (
        <Tiles fill columns={4} narrowest={190}>
          {quick()}
        </Tiles>
      )}
    </view>
  );
}
