import { bytes, percent, percentPoints, t } from "@lantharos/kontur";
import { signalLevel } from "@luft/network";
import {
  computer,
  displays,
  network,
  power,
  security,
  sound,
  storage,
  systemUpdates,
  type SystemUpdates,
} from "../commands";
import { wiredName } from "../connections/network/current";
import { speed } from "../connections/network/profile/details";
import { versionName } from "../system/computer/about";
import { fraction, work } from "../system/updates/state";
import type { CardProps } from "./card";

export type CardInfo = Omit<CardProps, "onClick" | "children" | "large" | "picture">;

const levels = { excellent: "excellent", good: "good", ok: "fair", weak: "weak", none: "weak" } as const;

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
        quality: t(`settings-network-signal-${levels[signalLevel(active.strength)]}`),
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
  return {
    ...card,
    icon: "ethernet-port",
    title: wiredName(wired),
    detail: wired.speed ? speed(wired.speed) : undefined,
    device: wired.device,
  };
}

function display(): CardInfo | undefined {
  const heads = displays()?.displays.filter(({ enabled }) => enabled) ?? [];
  const [first] = heads;
  if (!first) return;
  const names = heads.map(({ name }) => name);
  const card = { id: "display", plate: "devices", icon: "monitor" } as const;
  if (heads.length > 1)
    return { ...card, title: t("settings-home-displays", { count: names.length }), detail: names.join(", ") };
  const mode = first.modes.find(({ current }) => current);
  const detail = mode && [
    t("settings-display-resolution", { width: String(mode.width), height: String(mode.height) }),
    t("settings-display-refresh-rate", { rate: Math.round(mode.hz) }),
  ];
  return { ...card, title: names[0]!, detail: detail?.join(" · ") };
}

function volume(): CardInfo | undefined {
  const state = sound();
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

function updateTitle(update: SystemUpdates | null | undefined) {
  if (!update) return "settings-page-updates";
  if (update.available || update.status.staged) return "settings-home-update-ready";
  return update.checked ? "settings-home-up-to-date" : "settings-home-never-checked";
}

function update(): CardInfo {
  const state = systemUpdates();
  const running = work();
  return {
    id: "updates",
    plate: "system",
    icon: "refresh-cw",
    title: running ?? t(updateTitle(state)),
    detail: state?.status.current.version ? versionName(state.status.current.version) : (computer().os ?? undefined),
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
    detail: t(`settings-power-${charge === "discharging" ? "on-battery" : charge}`),
    level: () => level / 100,
  };
}

function protection(): CardInfo | undefined {
  const trust = security()?.trust;
  if (!trust?.disk.device) return;
  const { disk, secureBoot, startup } = trust;
  const safe = disk.encrypted && !disk.secureBootChanged && secureBoot !== "off" && !startup.withoutKey;
  return {
    id: "privacy",
    plate: "protection",
    icon: safe ? "shield-check" : "shield-alert",
    title: t(safe ? "settings-home-protected" : "settings-home-could-be-safer"),
    detail: t(disk.encrypted ? "settings-home-encrypted" : "settings-home-not-encrypted"),
  };
}

export const overview = () =>
  [display(), volume(), drive(), update(), battery(), protection()].filter((card) => card !== undefined);
