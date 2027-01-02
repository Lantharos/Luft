import { createMemo } from "@lantharos/adler";
import { feed } from "@lantharos/adler/shell";
import { t, Tiles, ToggleTile } from "@lantharos/kontur";
import { run } from "../shared/bridge";
import { Traffic } from "../connections/network/traffic";
import { change, read } from "../shared/controls";
import type { Navigation } from "../pages";
import { computer } from "../shared/system";
import type { Bluetooth } from "../connections/types";
import { allowedPath } from "../shell/visibility";
import { currentWallpaper, wallpaperName } from "../personalization/wallpaper/current";
import { Card } from "./card";
import { connection, network, overview } from "./cards";

const bluetooth = feed<Bluetooth | null>("settings.bluetooth");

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
    <Card
      large
      id="wallpaper"
      plate="look"
      icon="image"
      title={wallpaperName()}
      detail={t(read("interface.color-scheme") === "prefer-dark" ? "settings-home-dark" : "settings-home-light")}
      picture={currentWallpaper()}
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
        onChange={(on) => run("wifi", on)}
        disabled={preview || !wifi()?.hardwareEnabled}
      />
    ),
    visible("bluetooth") && adapter() && (
      <ToggleTile
        icon="bluetooth"
        label={t("settings-page-bluetooth")}
        checked={() => !!adapter()?.powered}
        onChange={(on) => run("power", on)}
        disabled={preview || !!adapter()?.blocked}
      />
    ),
    visible("display") && (
      <ToggleTile
        icon="sun"
        label={t("settings-display-night-light")}
        checked={() => read<boolean>("night.enabled")}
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
