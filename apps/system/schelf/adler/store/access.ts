import { t } from "@luft/porcelain";

export interface Extension {
  permissions: string[];
  helper: boolean;
  network: string[];
  listen: { port: number; protocol: string }[];
}

interface Bus {
  talk?: string[];
  own?: string[];
}

interface Permissions {
  sockets?: string[];
  shared?: string[];
  devices?: string[];
  filesystems?: string[];
  sessionBus?: string[];
  systemBus?: string[];
  "session-bus"?: Bus;
  "system-bus"?: Bus;
}

export interface Access {
  access?: Permissions;
  extension?: Extension;
  inShell?: boolean;
  fullAccess?: boolean;
}

function extensionAccess(extension: Extension) {
  const { permissions, network, listen, helper } = extension;
  const list = permissions.map((name) => t("extension-access-" + name));
  if (helper) list.push(t("extension-access-helper"));
  if (network.length) list.push(t("extension-access-network", { hosts: network.join(", ") }));
  if (listen.length)
    list.push(
      t("extension-access-listen", {
        count: listen.length,
        ports: listen.map((item) => item.port + "/" + item.protocol).join(", "),
      }),
    );
  return list.length ? list : [t("extension-access-basics")];
}

const names: Record<string, string> = {
  network: "internet",
  all: "all-devices",
  usb: "usb",
  serial: "serial",
  input: "input",
  microphone: "microphone",
  camera: "camera",
  windows: "windows",
  pulseaudio: "sound",
  playback: "sound",
  x11: "x11",
  "ssh-auth": "keys",
  "gpg-agent": "keys",
  cups: "printers",
  home: "home",
  "~": "home",
  host: "all-files",
  "xdg-download": "folder-downloads",
  "xdg-documents": "folder-documents",
  "xdg-pictures": "folder-pictures",
  "xdg-videos": "folder-videos",
  "xdg-music": "folder-music",
  "xdg-desktop": "folder-desktop",
  "org.freedesktop.secrets": "secrets",
  "org.freedesktop.Flatpak": "outside-sandbox",
  "system-bus": "outside-sandbox",
  "session-bus": "outside-sandbox",
};
export function permissions({ access, extension, fullAccess, inShell }: Access) {
  if (fullAccess) return [t("store-all-access")];
  if (inShell)
    return [
      t("extension-inside-luft-input"),
      t("extension-inside-luft-anything"),
      ...(extension ? extensionAccess(extension) : []),
    ];
  if (extension) return extensionAccess(extension);
  if (!access) return [];
  const listed = new Set<string>();
  const add = (value: string) => {
    if (!value.startsWith("!")) listed.add(Object.hasOwn(names, value) ? t("permission-" + names[value]) : value);
  };
  for (const file of access.filesystems ?? []) {
    if (file.startsWith("!")) continue;
    const place = file.replace(/:ro$/, "");
    const label = Object.hasOwn(names, place) ? t("permission-" + names[place]) : place;
    listed.add(file.endsWith(":ro") ? t("store-read-only", { place: label }) : label);
  }
  const bus = (rule?: Bus) => [...(rule?.talk ?? []), ...(rule?.own ?? [])];
  for (const list of [
    access.sockets,
    access.shared,
    access.devices,
    access.sessionBus,
    access.systemBus,
    bus(access["session-bus"]),
    bus(access["system-bus"]),
  ]) {
    for (const value of list ?? []) add(value);
  }
  return listed.size ? [...listed] : [t("store-no-access")];
}
