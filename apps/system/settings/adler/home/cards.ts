import { feed } from "@lantharos/adler/shell";
import { signalLevel } from "@luft/network";
import { bytes, formats, percent, percentPoints, t } from "@lantharos/kontur";
import { power } from "../devices/power/page";
import { computer } from "../shared/system";
import { versionName } from "../system/computer/about";
import type { SoundSnapshot } from "../devices/audio/types";
import type { Network } from "../connections/types";
import type { Trust } from "../protection/encryption/types";
import type { Storage } from "../system/computer/types";
import { fraction, image, work, type Image } from "../system/updates/state";
import type { CardProps } from "./card";

type Head = [
  [string, string, string, string],
  boolean,
  boolean,
  boolean,
  number[],
  [string, number, number, number, boolean, boolean, boolean][],
];

export type CardInfo = Omit<CardProps, "onClick" | "children" | "large" | "picture">;

const monitors = feed<[number, boolean, Head[]] | null>("settings.display");
export const network = feed<Network | null>("settings.network");
const audio = feed<SoundSnapshot | null>("settings.audio");
const storage = feed<Storage | null>("settings.storage");
const security = feed<{ trust?: Trust }>("settings.trust");

const levels = { excellent: "excellent", good: "good", ok: "fair", weak: "weak", none: "weak" };

function speed(megabits: number) {
  const giga = megabits >= 1000;
  return new Intl.NumberFormat(formats(), {
    style: "unit",
    unit: giga ? "gigabit-per-second" : "megabit-per-second",
  }).format(giga ? megabits / 1000 : megabits);
}

export function connection(): CardInfo & { device?: string } {
  const data = network();
  const wifi = data?.wifi;
  const active = wifi?.networks.find(({ state }) => state === "connected");
  const card = { id: "network", plate: "connections" } as const;
  if (active)
    return {
      ...card,
      icon: "wifi",
      title: active.ssid,
      detail: t("settings-home-signal", {
        quality: t("settings-network-signal-" + levels[signalLevel(active.strength)]),
      }),
      device: wifi?.device,
    };
  const wired = data?.wired.find(({ state }) => state === "connected");
  if (!wired)
    return {
      ...card,
      icon: "wifi",
      title: t(wifi?.enabled === false ? "settings-network-wifi-off" : "settings-network-link-disconnected"),
    };
  const several = data!.wired.filter(({ phone }) => !phone).length > 1;
  const name = wired.phone
    ? wired.name || t("settings-network-phone")
    : several
      ? t("settings-network-ethernet-named", { name: wired.name })
      : t("settings-network-ethernet");
  return {
    ...card,
    icon: "ethernet-port",
    title: name,
    detail: wired.speed ? speed(wired.speed) : undefined,
    device: wired.device,
  };
}

function display(): CardInfo | undefined {
  const heads = monitors()?.[2].filter(([, , enabled]) => enabled) ?? [];
  const [first] = heads;
  if (!first) return;
  const names = heads.map(([[id, make, model]]) => [make, model].join(" ").trim() || id);
  const card = { id: "display", plate: "devices", icon: "monitor" } as const;
  if (heads.length > 1)
    return { ...card, title: t("settings-home-displays", { count: names.length }), detail: names.join(", ") };
  const mode = first[5].find(([, , , , , current]) => current);
  const detail = mode && [
    t("settings-display-resolution", { width: String(mode[1]), height: String(mode[2]) }),
    t("settings-display-refresh-rate", { rate: Math.round(mode[3] / 1000) }),
  ];
  return { ...card, title: names[0]!, detail: detail?.join(" · ") };
}

function sound(): CardInfo | undefined {
  const state = audio();
  const output = state?.outputs.find(({ name }) => name === state.defaultOutput);
  if (!output) return;
  const { muted, volume, description } = output;
  return {
    id: "sounds",
    plate: "devices",
    icon: muted ? "volume-x" : "volume-2",
    title: description,
    detail: muted ? t("settings-home-muted") : t("settings-home-volume", { volume: percent(volume) }),
    level: () => (muted ? 0 : volume),
  };
}

function drive(): CardInfo | undefined {
  const state = storage();
  if (!state?.total) return;
  const { free, total } = state;
  return {
    id: "system",
    plate: "system",
    icon: "hard-drive",
    title: t("settings-home-free", { free: bytes(free) }),
    detail: t("settings-home-total", { total: bytes(total) }),
    level: () => 1 - free / total,
  };
}

function updateTitle(update: Image | null | undefined) {
  if (!update) return "settings-page-updates";
  if (update.available || update.status.staged) return "settings-home-update-ready";
  return update.checked ? "settings-home-up-to-date" : "settings-home-never-checked";
}

function update(): CardInfo {
  const state = image();
  const running = work();
  return {
    id: "updates",
    plate: "system",
    icon: "refresh-cw",
    title: running ?? t(updateTitle(state)),
    detail: versionName(state?.status.current.version || computer().os),
    level: running ? () => fraction() ?? 0 : undefined,
  };
}

function battery(): CardInfo | undefined {
  const state = power()?.battery;
  if (!state) return;
  const { charge, level } = state;
  return {
    id: "power",
    plate: "devices",
    icon: charge === "charging" ? "battery-charging" : "battery-full",
    title: percentPoints(level),
    detail: t("settings-power-" + (charge === "discharging" ? "on-battery" : charge)),
    level: () => level / 100,
  };
}

function protection(): CardInfo | undefined {
  const trust = security()?.trust;
  if (!trust?.disk.device) return;
  const { disk, secureBoot, startup } = trust;
  const safe =
    disk.encrypted && !disk.secureBootChanged && secureBoot !== "off" && !startup.withoutKey;
  return {
    id: "privacy",
    plate: "protection",
    icon: safe ? "shield-check" : "shield-alert",
    title: t(safe ? "settings-home-protected" : "settings-home-could-be-safer"),
    detail: t(disk.encrypted ? "settings-home-encrypted" : "settings-home-not-encrypted"),
  };
}

export const overview = () =>
  [display(), sound(), drive(), update(), battery(), protection()].filter((card) => card !== undefined);
