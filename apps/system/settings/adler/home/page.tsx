import { createMemo, feed } from "@lantharos/adler";
import { colors, Icon, t } from "@luft/kontur";
import { run } from "../shared/bridge";
import { Traffic } from "../connections/network/traffic";
import { change, read } from "../shared/controls";
import type { Navigation } from "../pages";
import { computer } from "../shared/system";
import type { Bluetooth } from "../shared/types";
import { allowedPath } from "../shell/visibility";
import { currentWallpaper, wallpaperName } from "../wallpaper/current";
import { Card, Rows } from "./card";
import { connection, network, overview } from "./cards";

const bluetooth = feed<Bluetooth | null>("settings.bluetooth");

interface QuickProps {
  icon: string;
  label: string;
  checked: () => boolean;
  choose: (next: boolean) => void;
  disabled?: boolean;
}

function Quick({ icon, label, checked, choose, disabled = false }: QuickProps) {
  return (
    <view
      class="items-center rounded-group px-3.5 gap-3 bg-raised"
      style={{
        minHeight: 60,
        opacity: disabled ? 0.5 : 1,
        hover: disabled ? undefined : { background: colors.hover },
        pressed: disabled ? undefined : { background: colors.selected },
      }}
      accessibility={() => ({ role: "switch", label, checked: checked(), disabled })}
      onClick={() => !disabled && choose(!checked())}
    >
      <view
        class="size-[34px] shrink-0 items-center justify-center rounded-full"
        style={() => ({ background: checked() ? colors.accent : colors.control })}
      >
        {() => <Icon name={icon} size={16} color={checked() ? colors.accentText : colors.text} />}
      </view>
      <view class="grow min-w-0 text-body font-medium truncate">{label}</view>
    </view>
  );
}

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
      <Quick
        icon="wifi"
        label={t("settings-network-wifi")}
        checked={() => !!wifi()?.enabled}
        choose={(on) => run("wifi", on)}
        disabled={preview || !wifi()?.hardwareEnabled}
      />
    ),
    visible("bluetooth") && adapter() && (
      <Quick
        icon="bluetooth"
        label={t("settings-page-bluetooth")}
        checked={() => !!adapter()?.powered}
        choose={(on) => run("power", on)}
        disabled={preview || !!adapter()?.blocked}
      />
    ),
    visible("display") && (
      <Quick
        icon="sun"
        label={t("settings-display-night-light")}
        checked={() => read<boolean>("night.enabled")}
        choose={(on) => change({ "night.enabled": on })}
      />
    ),
    visible("sounds") && (
      <Quick
        icon="bell-off"
        label={t("settings-home-do-not-disturb")}
        checked={() => !read("notifications.show-banners")}
        choose={(on) => change({ "notifications.show-banners": !on })}
      />
    ),
  ];
  return (
    <view class="flex-col gap-2">
      <Rows
        columns={2}
        narrowest={300}
        items={() =>
          [
            visible("network") && <Connection onClick={() => open("network")} />,
            visible("wallpaper") && <Wallpaper onClick={() => open("wallpaper")} />,
          ].filter(Boolean)
        }
      />
      <Rows
        columns={4}
        narrowest={200}
        items={() =>
          cards().map((card) => <Card {...card} onClick={() => open(card.id === "updates" ? "system" : card.id)} />)
        }
      />
      <Rows columns={4} narrowest={190} items={() => quick().filter(Boolean)} />
    </view>
  );
}
