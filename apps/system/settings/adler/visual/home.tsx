import { allowedPath } from "../visibility";
import { tint, type Tint } from "./tints";
import { createMemo, createSignal, feed, textScale, type Child } from "@lantharos/adler";
import { Icon, bytes, colors, t, formats, percent, percentPoints } from "@luft/porcelain";
import type { Bluetooth, Network, SoundSnapshot, Storage, Trust } from "../../src/lib/bindings";
import { change, read } from "../controls";
import { run } from "../connections/common";
import { power } from "../devices/power";
import type { Destination } from "../pages";
import { computer } from "../sections/shared";
import { wallpaperName } from "../wallpaper";
import { currentWallpaper } from "./desktop";
import { signalLevel } from "../../../../../packages/web/network/bridge/signal";
import { Traffic } from "./traffic";

type Head = [
  [string, string, string, string],
  boolean,
  boolean,
  boolean,
  number[],
  [string, number, number, number, boolean, boolean, boolean][],
];
type Update = { status: { staged: unknown; current: { version: string | null } }; checked: number | null; available: unknown };
const monitors = feed<[number, boolean, Head[]] | null>("settings.display");
const network = feed<Network | null>("settings.network");
const bluetooth = feed<Bluetooth | null>("settings.bluetooth");
const audio = feed<SoundSnapshot | null>("settings.audio");
const updates = feed<Update | null>("updates.system");
const homeStorage = feed<Storage | null>("settings.storage");
const security = feed<{ trust?: Trust }>("settings.trust");

interface Tile {
  id: Destination;
  title: string;
  icon: string;
  detail?: string;
  level?: number;
  picture?: string | null;
  visual?: () => Child;
}

function cardTint(id: Destination): Tint {
  if (id === "network") return "connections";
  if (id === "wallpaper") return "look";
  if (id === "system" || id === "updates") return "system";
  if (id === "privacy") return "protection";
  return "devices";
}

function Card({ tile, open, large }: { tile: Tile; open: (id: Destination) => void; large?: boolean }) {
  const { icon, title, detail, level, picture, visual } = tile;
  return (
    <view
      class="group grow min-w-0 w-0 flex-col rounded-[22px] bg-raised hover:bg-hover overflow-hidden py-4 px-[18px] gap-3"
      style={{ pressed: { opacity: 0.84 }, height: large ? 252 : 128, width: large ? 314 : 0, shrink: large ? 1 : 0 }}
      onClick={() => open(tile.id === "updates" ? "system" : tile.id)}
      accessibility={{ role: "button", label: title }}
    >
      {picture && (
        <image class="absolute inset-0 w-full h-full rounded-[22px] group-hover:opacity-90" src={picture} fit="cover" />
      )}
      <view>
        <view class="size-8 items-center justify-center rounded-[10px]" style={{ background: tint(cardTint(tile.id)) }}>
          <Icon name={icon} size={19} color="#ffffff" />
        </view>
      </view>
      {visual ? visual() : <view class="grow" />}
      {level !== undefined && (
        <view class="h-2 rounded-full bg-selected">
          <view
            class="rounded-full"
            style={{ background: colors.accent, width: `${Math.min(1, Math.max(level, 0)) * 100}%` }}
          />
        </view>
      )}
      <view class="flex-col gap-px" style={picture ? { textShadow: { y: 1, blur: 6, color: "#00000099" } } : undefined}>
        <view class="truncate text-[17px] font-semibold" style={{ color: picture ? "#ffffff" : colors.text }}>
          {title}
        </view>
        {detail && (
          <view class="truncate text-[13px]" style={{ color: picture ? "#ffffffde" : colors.muted }}>
            {detail}
          </view>
        )}
      </view>
    </view>
  );
}

function connection(): Tile {
  const data = network();
  const wifi = data?.wifi;
  const active = wifi?.networks.find((n) => n.state === "connected");
  const wired = data?.wired.find((n) => n.state === "connected");
  const device = active ? wifi?.device : wired?.device;
  const wiredTitle = wired?.phone
    ? wired.name || t("settings-network-phone")
    : data && data.wired.filter((item) => !item.phone).length > 1 && wired
      ? t("settings-network-ethernet-named", { name: wired.name })
      : t("settings-network-ethernet");
  const levels = { excellent: "excellent", good: "good", ok: "fair", weak: "weak", none: "weak" };
  return {
    id: "network",
    icon: active || !wired ? "wifi" : "ethernet-port",
    title:
      active?.ssid ??
      (wired ? wiredTitle : t(wifi?.enabled === false ? "settings-network-wifi-off" : "settings-network-link-disconnected")),
    detail: active
      ? t("settings-home-signal", { quality: t("settings-network-signal-" + levels[signalLevel(active.strength)]) })
      : wired?.speed
        ? new Intl.NumberFormat(formats, {
            style: "unit",
            unit: wired.speed >= 1000 ? "gigabit-per-second" : "megabit-per-second",
          }).format(wired.speed >= 1000 ? wired.speed / 1000 : wired.speed)
        : undefined,
    visual: device ? () => <Traffic device={device} /> : undefined,
  };
}

function smallTiles(): Tile[] {
  const cards: Tile[] = [];
  const displays = monitors()?.[2].filter((d) => d[2]) ?? [];
  const names = displays.map(([[id, make, model]]) => [make, model].join(" ").trim() || id);
  const mode = displays[0]?.[5].find((m) => m[5]);
  if (displays.length)
    cards.push({
      id: "display",
      icon: "monitor",
      title: displays.length === 1 ? names[0]! : t("settings-home-displays", { count: names.length }),
      detail:
        displays.length === 1 && mode
          ? t("settings-display-resolution", { width: String(mode[1]), height: String(mode[2]) }) +
            " · " +
            t("settings-display-refresh-rate", { rate: Math.round(mode[3] / 1000) })
          : names.join(", "),
    });
  const sound = audio();
  const output = sound?.outputs.find((o) => o.name === sound.defaultOutput);
  if (output)
    cards.push({
      id: "sounds",
      icon: output.muted ? "volume-x" : "volume-2",
      title: output.description,
      detail: output.muted ? t("settings-home-muted") : t("settings-home-volume", { volume: percent(output.volume) }),
      level: output.muted ? 0 : output.volume,
    });
  const { os } = computer();
  const storage = homeStorage();
  if (storage?.total)
    cards.push({
      id: "system",
      icon: "hard-drive",
      title: t("settings-home-free", { free: bytes(storage.free) }),
      detail: t("settings-home-total", { total: bytes(storage.total) }),
      level: 1 - storage.free / storage.total,
    });
  const update = updates();
  const [release, number] = (update?.status.current.version || os).split("-nightly.");
  cards.push({
    id: "updates",
    icon: "refresh-cw",
    title: t(
      !update
        ? "settings-page-updates"
        : update.available || update.status.staged
          ? "settings-home-update-ready"
          : update.checked
            ? "settings-home-up-to-date"
            : "settings-home-never-checked",
    ),
    detail: number ? t("settings-version-nightly", { release: release!, number }) : release,
  });
  const battery = power()?.battery;
  if (battery)
    cards.push({
      id: "power",
      icon: battery.charge === "charging" ? "battery-charging" : "battery-full",
      title: percentPoints(battery.level),
      detail: t("settings-power-" + (battery.charge === "discharging" ? "on-battery" : battery.charge)),
      level: battery.level / 100,
    });
  const trust = security()?.trust;
  if (trust?.disk.device) {
    const { disk, secureBoot, startup } = trust;
    const safe = disk.encrypted && !disk.secureBootChanged && !disk.tpmRefused && secureBoot !== "off" && !startup.withoutKey;
    cards.push({
      id: "privacy",
      icon: safe ? "shield-check" : "shield-alert",
      title: t(safe ? "settings-home-protected" : "settings-home-could-be-safer"),
      detail: t(disk.encrypted ? "settings-home-encrypted" : "settings-home-not-encrypted"),
    });
  }
  return cards;
}

function quick(icon: string, id: string, checked: () => boolean, choose: (next: boolean) => void, disabled = false) {
  const label = t(id);
  return (
    <view
      class="grow items-center rounded-[18px] px-3.5 py-2.5 gap-3 bg-raised hover:bg-hover"
      style={{
        pressed: disabled ? undefined : { background: colors.selected },
        minHeight: 60,
        width: 180,
        opacity: disabled ? 0.45 : 1,
      }}
      accessibility={() => ({ role: "switch", label, checked: checked(), disabled })}
      onClick={disabled ? undefined : () => choose(!checked())}
    >
      <view
        class="size-[34px] items-center justify-center rounded-full"
        style={() => ({ background: checked() ? colors.accent : colors.selected })}
      >
        {() => <Icon name={icon} size={16} color={checked() ? colors.accentText : colors.text} />}
      </view>
      <view class="grow w-0 text-sm font-medium">{label}</view>
    </view>
  );
}

export function Home({ open, visible }: { open: (id: Destination) => void; visible: (id: Destination) => boolean }) {
  const [width, resize] = createSignal(0);
  const columns = createMemo(() => Math.max(1, Math.min(4, Math.floor((width() + 12) / (210 * textScale())))));
  const { preview } = computer();
  const output = createMemo(() => smallTiles().filter((tile) => visible(tile.id)));
  const wifi = createMemo(() => network()?.wifi);
  const adapter = createMemo(() => bluetooth()?.adapter);
  return (
    <view class="flex-col gap-3" onLayout={(w) => resize(w)}>
      <view class="gap-3 flex-wrap">
        {visible("network") && (() => <Card large open={open} tile={connection()} />)}
        {visible("wallpaper") &&
          (() => (
            <Card
              large
              open={open}
              tile={{
                id: "wallpaper",
                title: wallpaperName(),
                picture: currentWallpaper(),
                icon: "image",
                detail: t(read("interface.color-scheme") === "prefer-dark" ? "settings-home-dark" : "settings-home-light"),
              }}
            />
          ))}
      </view>
      {() => {
        const tiles = output();
        const rows = Math.ceil(tiles.length / columns());
        return Array.from({ length: rows }, (_, i) => {
          const start = Math.ceil((i * tiles.length) / rows);
          const end = Math.ceil(((i + 1) * tiles.length) / rows);
          return (
            <view class="gap-3">
              {tiles.slice(start, end).map((tile) => (
                <Card open={open} tile={tile} />
              ))}
            </view>
          );
        });
      }}
      <view class="gap-3 flex-wrap">
        {() =>
          visible("network") &&
          allowedPath("network/wifi") &&
          wifi() &&
          quick(
            "wifi",
            "settings-network-wifi",
            () => !!wifi()?.enabled,
            (on) => run("wifi", on),
            preview || !wifi()?.hardwareEnabled,
          )
        }
        {() =>
          visible("bluetooth") &&
          adapter() &&
          quick(
            "bluetooth",
            "settings-page-bluetooth",
            () => !!adapter()?.powered,
            (on) => run("power", on),
            preview || !!adapter()?.blocked,
          )
        }
        {visible("display") &&
          quick(
            "sun",
            "settings-display-night-light",
            () => read<boolean>("night.enabled"),
            (on) => change({ "night.enabled": on }),
          )}
        {visible("sounds") &&
          quick(
            "bell-off",
            "settings-home-do-not-disturb",
            () => !read("notifications.show-banners"),
            (on) => change({ "notifications.show-banners": !on }),
          )}
      </view>
    </view>
  );
}
