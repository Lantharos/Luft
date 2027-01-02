import { t, type IconName } from "@lantharos/kontur";
import type { Permissions } from "../commands.ts";

export interface PermissionRow {
  icon: IconName;
  title: string;
  description: string;
  /** Every folder it stands for, when there’s more than one. */
  paths?: string[];
  /** Whether it reaches something someone may not expect. */
  notable: boolean;
}

const FOLDERS = {
  "xdg-download": "permission-folder-downloads",
  "xdg-documents": "permission-folder-documents",
  "xdg-pictures": "permission-folder-pictures",
  "xdg-music": "permission-folder-music",
  "xdg-videos": "permission-folder-videos",
  "xdg-desktop": "permission-folder-desktop",
  "xdg-public-share": "permission-folder-public",
  "xdg-templates": "permission-folder-templates",
} as const;
const HOST = ["host", "host-os", "host-etc"];
const HOME = ["home", "~"];
/** Places every app finds its own files in, which say nothing about it. */
const HIDDEN = ["xdg-run", "xdg-config", "xdg-cache", "xdg-data", "/run/"];

const hasName = (place: string): place is keyof typeof FOLDERS => Object.hasOwn(FOLDERS, place);

function files(filesystems: string[]): PermissionRow[] {
  const granted = filesystems
    .filter((entry) => !entry.startsWith("!") && !HIDDEN.some((prefix) => entry.startsWith(prefix)))
    .map((entry) => {
      const [place, mode] = entry.split(":");
      return { place: place!, readOnly: mode === "ro" };
    });
  const mode = (readOnly: boolean) => t(readOnly ? "permission-files-read-only" : "permission-files-read-write");
  const host = granted.find(({ place }) => HOST.includes(place));
  if (host)
    return [
      { icon: "hard-drive", title: t("permission-all-files"), description: mode(host.readOnly), notable: true },
    ];
  const rows: PermissionRow[] = [];
  const home = granted.find(({ place }) => HOME.includes(place));
  if (home)
    rows.push({ icon: "folder-open", title: t("permission-home"), description: mode(home.readOnly), notable: true });
  const paths: string[] = [];
  for (const { place, readOnly } of granted) {
    if (hasName(place))
      rows.push({ icon: "folder", title: t(FOLDERS[place]), description: mode(readOnly), notable: !readOnly });
    else if (place !== home?.place) paths.push(place);
  }
  if (paths.length)
    rows.push({
      icon: "folder",
      title: t("permission-other-folders"),
      description: paths.join(", "),
      paths,
      notable: true,
    });
  return rows;
}

type Grant =
  | "outside-sandbox"
  | "internet"
  | "all-devices"
  | "usb"
  | "serial"
  | "input"
  | "x11"
  | "microphone"
  | "camera"
  | "power"
  | "windows"
  | "secrets"
  | "keys"
  | "printers"
  | "none";

const row = (grant: Grant, icon: IconName, notable: boolean): PermissionRow => ({
  icon,
  title: t(`permission-${grant}`),
  description: t(`permission-${grant}-description`),
  notable,
});

function hardware(devices: string[]): PermissionRow[] {
  if (devices.includes("all")) return [row("all-devices", "usb", true)];
  const rows: PermissionRow[] = [];
  if (devices.includes("usb")) rows.push(row("usb", "usb", true));
  if (devices.includes("serial")) rows.push(row("serial", "usb", true));
  if (devices.includes("input")) rows.push(row("input", "gamepad-2", false));
  return rows;
}

/** What a sandbox opens to an app, the notable parts first. */
export function permissionRows(permissions: Permissions): PermissionRow[] {
  const { shared, sockets, devices, filesystems, sessionBus, systemBus } = permissions;
  const bus = [...sessionBus, ...systemBus];
  const sound = (description: string): PermissionRow => ({
    icon: "volume-2",
    title: t("permission-sound"),
    description,
    notable: false,
  });
  const rows: PermissionRow[] = [];
  if (bus.includes("org.freedesktop.Flatpak") || sockets.includes("system-bus") || sockets.includes("session-bus"))
    rows.push(row("outside-sandbox", "square-terminal", true));
  rows.push(...files(filesystems));
  if (shared.includes("network")) rows.push(row("internet", "globe", false));
  rows.push(...hardware(devices));
  if (sockets.includes("x11") && !sockets.includes("fallback-x11"))
    rows.push(row("x11", "app-window", !sockets.includes("wayland")));
  if (devices.includes("microphone")) rows.push(row("microphone", "mic", true));
  if (devices.includes("camera")) rows.push(row("camera", "camera", true));
  if (devices.includes("power")) rows.push(row("power", "battery-medium", true));
  if (devices.includes("windows")) rows.push(row("windows", "monitor-up", true));
  if (sockets.includes("pulseaudio")) rows.push(sound(t("permission-pulseaudio-description")));
  if (sockets.includes("playback")) rows.push(sound(t("permission-playback-description")));
  if (bus.includes("org.freedesktop.secrets")) rows.push(row("secrets", "key-round", true));
  if (sockets.includes("ssh-auth") || sockets.includes("gpg-agent")) rows.push(row("keys", "key-round", true));
  if (sockets.includes("cups")) rows.push(row("printers", "printer", false));
  if (!rows.length) return [row("none", "shield-check", false)];
  if (sessionBus.length > 4)
    rows.push({
      icon: "messages-square",
      title: t("permission-session-bus"),
      description: t("permission-session-bus-description", { count: sessionBus.length }),
      notable: false,
    });
  return rows.sort((a, b) => Number(b.notable) - Number(a.notable));
}
