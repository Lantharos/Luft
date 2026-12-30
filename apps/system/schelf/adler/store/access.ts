import { formats, t } from "@luft/porcelain";
import { permissionRows, type Permissions } from "../../src/lib/app/permissionRows.ts";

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

type Grants = Partial<Permissions> & {
  "session-bus"?: Bus;
  "system-bus"?: Bus;
};

export interface Access {
  access?: Grants;
  extension?: Extension;
  inShell?: boolean;
  fullAccess?: boolean;
  reason?: string;
}

export interface Ability {
  icon: string;
  title: string;
  description?: string;
}

const extensionIcons: Record<string, string> = {
  wallpaper: "image",
  "quick-settings": "toggle-right",
  taskbar: "panel-bottom",
  search: "search",
  notifications: "bell",
  weather: "cloud-sun",
  location: "map-pin",
  media: "music",
  popups: "panel-top",
  typing: "keyboard",
  sounds: "volume-2",
  "audio-levels": "audio-lines",
  calls: "phone",
  "locked-sounds": "lock",
  "input-sounds": "keyboard",
  "do-not-disturb": "bell-off",
  "screen-effects": "sparkles",
  clipboard: "clipboard",
  "file-actions": "list-plus",
  calendar: "calendar",
};

const list = new Intl.ListFormat(formats, { type: "conjunction" });
function extensionAccess(extension: Extension) {
  const { permissions, network, listen, helper } = extension;
  const rows = permissions.map((name) => ({
    icon: extensionIcons[name] ?? "shield-check",
    title: extensionIcons[name] ? t("extension-access-" + name) : name,
  }));
  if (network.length)
    rows.push({ icon: "globe", title: t("extension-access-network", { hosts: list.format(network) }) });
  if (listen.length)
    rows.push({
      icon: "radio-tower",
      title: t("extension-access-listen", {
        count: listen.length,
        ports: list.format(listen.map((item) => item.port + "/" + item.protocol)),
      }),
    });
  if (helper) rows.push({ icon: "cpu", title: t("extension-access-helper") });
  return rows.length ? rows : [{ icon: "shield-check", title: t("extension-access-basics") }];
}

function sandbox(access: Grants) {
  const bus = (rule?: Bus) => [...(rule?.talk ?? []), ...(rule?.own ?? [])];
  return permissionRows(
    {
      filesystems: access.filesystems ?? [],
      sockets: access.sockets ?? [],
      shared: access.shared ?? [],
      devices: access.devices ?? [],
      sessionBus: access.sessionBus ?? bus(access["session-bus"]),
      systemBus: access.systemBus ?? bus(access["system-bus"]),
    },
    t,
    formats,
  );
}

export function permissions({ access, extension, fullAccess, inShell }: Access): Ability[] {
  if (fullAccess)
    return [
      { icon: "folder", title: t("full-access-files") },
      { icon: "usb", title: t("full-access-devices") },
      { icon: "clipboard", title: t("full-access-clipboard") },
      { icon: "key-round", title: t("full-access-keyring") },
      { icon: "square-terminal", title: t("full-access-programs") },
    ];
  if (inShell)
    return [
      { icon: "keyboard", title: t("extension-inside-luft-input") },
      { icon: "shield-alert", title: t("extension-inside-luft-anything") },
      ...(extension ? extensionAccess(extension) : []),
    ];
  if (extension) return extensionAccess(extension);
  return access ? sandbox(access) : [];
}

export function sensitiveAccess(access: Grants) {
  return sandbox(access).filter((row) => row.notable).length;
}
