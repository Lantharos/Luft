export interface Permissions {
  shared: string[];
  sockets: string[];
  devices: string[];
  filesystems: string[];
  sessionBus: string[];
  systemBus: string[];
}

type Translate = (id: string, args?: Record<string, string | number>) => string;

export interface PermissionRow {
  icon:
    | "app-window"
    | "camera"
    | "folder"
    | "folder-open"
    | "gamepad-2"
    | "globe"
    | "hard-drive"
    | "key-round"
    | "messages-square"
    | "mic"
    | "monitor-up"
    | "printer"
    | "shield-check"
    | "square-terminal"
    | "usb"
    | "volume-2";
  title: string;
  description: string;
  /** Every folder it stands for, when there’s more than one. */
  paths?: string[];
  notable: boolean;
}

const FOLDERS: Record<string, string> = {
  "xdg-download": "permission-folder-downloads",
  "xdg-documents": "permission-folder-documents",
  "xdg-pictures": "permission-folder-pictures",
  "xdg-music": "permission-folder-music",
  "xdg-videos": "permission-folder-videos",
  "xdg-desktop": "permission-folder-desktop",
  "xdg-public-share": "permission-folder-public",
  "xdg-templates": "permission-folder-templates",
};

function files(filesystems: string[], t: Translate): PermissionRow[] {
  const entries = filesystems.map((entry) => {
    const [place, mode] = entry.split(":");
    return { place: place.replace(/^!/, ""), readOnly: mode === "ro", denied: place.startsWith("!") };
  });
  const hidden = ["xdg-run", "xdg-config", "xdg-cache", "xdg-data", "/run/"];
  const granted = entries.filter((entry) => !entry.denied && !hidden.some((prefix) => entry.place.startsWith(prefix)));
  const mode = (readOnly: boolean) =>
    t(readOnly ? "permission-files-read-only" : "permission-files-read-write", { count: 1 });
  const access: PermissionRow[] = [];
  const host = granted.find(
    (entry) => entry.place === "host" || entry.place === "host-os" || entry.place === "host-etc",
  );
  if (host) {
    access.push({
      icon: "hard-drive",
      title: t("permission-all-files"),
      description: mode(host.readOnly),
      notable: true,
    });
    return access;
  }
  const home = granted.find((entry) => entry.place === "home" || entry.place === "~");
  if (home)
    access.push({ icon: "folder-open", title: t("permission-home"), description: mode(home.readOnly), notable: true });
  for (const { place, readOnly } of granted) {
    if (FOLDERS[place])
      access.push({ icon: "folder", title: t(FOLDERS[place]), description: mode(readOnly), notable: !readOnly });
  }
  const paths = granted.map((entry) => entry.place).filter((place) => place !== home?.place && !FOLDERS[place]);
  if (paths.length)
    access.push({
      icon: "folder",
      title: t("permission-other-folders"),
      description: paths.join(", "),
      paths,
      notable: true,
    });
  return access;
}

export function permissionRows(permissions: Permissions, t: Translate): PermissionRow[] {
  const access: PermissionRow[] = [];
  const has = (list: string[], name: string) => list.includes(name);
  const bus = [...permissions.sessionBus, ...permissions.systemBus];
  if (
    bus.includes("org.freedesktop.Flatpak") ||
    permissions.sockets.includes("system-bus") ||
    permissions.sockets.includes("session-bus")
  ) {
    access.push({
      icon: "square-terminal",
      title: t("permission-outside-sandbox"),
      description: t("permission-outside-sandbox-description"),
      notable: true,
    });
  }
  access.push(...files(permissions.filesystems, t));
  if (has(permissions.shared, "network"))
    access.push({
      icon: "globe",
      title: t("permission-internet"),
      description: t("permission-internet-description"),
      notable: false,
    });
  if (has(permissions.devices, "all"))
    access.push({
      icon: "usb",
      title: t("permission-all-devices"),
      description: t("permission-all-devices-description"),
      notable: true,
    });
  else {
    if (has(permissions.devices, "usb"))
      access.push({
        icon: "usb",
        title: t("permission-usb"),
        description: t("permission-usb-description"),
        notable: true,
      });
    if (has(permissions.devices, "serial"))
      access.push({
        icon: "usb",
        title: t("permission-serial"),
        description: t("permission-serial-description"),
        notable: true,
      });
    if (has(permissions.devices, "input"))
      access.push({
        icon: "gamepad-2",
        title: t("permission-input"),
        description: t("permission-input-description"),
        notable: false,
      });
  }
  if (has(permissions.sockets, "x11") && !has(permissions.sockets, "fallback-x11")) {
    access.push({
      icon: "app-window",
      title: t("permission-x11"),
      description: t("permission-x11-description"),
      notable: !has(permissions.sockets, "wayland"),
    });
  }
  if (has(permissions.devices, "microphone"))
    access.push({
      icon: "mic",
      title: t("permission-microphone"),
      description: t("permission-microphone-description"),
      notable: true,
    });
  if (has(permissions.devices, "camera"))
    access.push({
      icon: "camera",
      title: t("permission-camera"),
      description: t("permission-camera-description"),
      notable: true,
    });
  if (has(permissions.devices, "windows"))
    access.push({
      icon: "monitor-up",
      title: t("permission-windows"),
      description: t("permission-windows-description"),
      notable: true,
    });
  if (has(permissions.sockets, "pulseaudio"))
    access.push({
      icon: "volume-2",
      title: t("permission-sound"),
      description: t("permission-pulseaudio-description"),
      notable: false,
    });
  if (has(permissions.sockets, "playback"))
    access.push({
      icon: "volume-2",
      title: t("permission-sound"),
      description: t("permission-playback-description"),
      notable: false,
    });
  if (bus.includes("org.freedesktop.secrets"))
    access.push({
      icon: "key-round",
      title: t("permission-secrets"),
      description: t("permission-secrets-description"),
      notable: true,
    });
  if (has(permissions.sockets, "ssh-auth") || has(permissions.sockets, "gpg-agent"))
    access.push({
      icon: "key-round",
      title: t("permission-keys"),
      description: t("permission-keys-description"),
      notable: true,
    });
  if (has(permissions.sockets, "cups"))
    access.push({
      icon: "printer",
      title: t("permission-printers"),
      description: t("permission-printers-description"),
      notable: false,
    });
  if (!access.length)
    access.push({
      icon: "shield-check",
      title: t("permission-none"),
      description: t("permission-none-description"),
      notable: false,
    });
  else if (permissions.sessionBus.length > 4)
    access.push({
      icon: "messages-square",
      title: t("permission-session-bus"),
      description: t("permission-session-bus-description", { count: permissions.sessionBus.length }),
      notable: false,
    });
  return access.sort((a, b) => Number(b.notable) - Number(a.notable));
}
