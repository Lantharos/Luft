import { localized, t, type IconName } from "@lantharos/kontur";
import type { ExtensionAccess, Permissions } from "../commands.ts";
import { permissionRows } from "../permissions/rows.ts";

/** What an app can get to, as its store or its sandbox tells. */
export interface Access {
  access?: Permissions | null;
  extension?: ExtensionAccess | null;
  /** Whether it runs inside Luft. */
  inShell?: boolean;
  /** Whether it runs without a sandbox. */
  fullAccess?: boolean;
  /** Why it says it needs full access. */
  reason?: string | null;
}

export interface Ability {
  icon: IconName;
  title: string;
  /** How far it goes, such as whether a folder can be changed. */
  reach?: string;
  hint?: string;
}

const places: IconName[] = ["folder", "folder-open", "hard-drive"];

const extensionIcons = {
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
} as const satisfies Record<string, IconName>;
type Known = keyof typeof extensionIcons;
const isKnown = (name: string): name is Known => Object.hasOwn(extensionIcons, name);

/** What an extension needs a permission for, as part of a sentence. */
export const needed = (name: string) =>
  name === "listen" || isKnown(name) ? t(`extension-access-${name}.needs`) : name;

const list = localized((formats) => new Intl.ListFormat(formats, { type: "conjunction" }));
function extensionAccess(extension: ExtensionAccess): Ability[] {
  const { permissions, network, listen, helper } = extension;
  const rows: Ability[] = permissions.map((name) =>
    isKnown(name)
      ? { icon: extensionIcons[name], title: t(`extension-access-${name}`) }
      : { icon: "shield-check", title: name },
  );
  if (network.length)
    rows.push({
      icon: "globe",
      title: t("extension-access-internet"),
      reach: list().format(network),
      hint: network.length > 1 ? network.join("\n") : undefined,
    });
  if (listen.length)
    rows.push({
      icon: "radio-tower",
      title: t("extension-access-devices"),
      reach: t("extension-access-ports", {
        count: listen.length,
        ports: list().format(listen.map((item) => item.port + "/" + item.protocol)),
      }),
    });
  if (helper) rows.push({ icon: "cpu", title: t("extension-access-helper") });
  return rows.length ? rows : [{ icon: "shield-check", title: t("extension-access-basics") }];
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
  if (!access) return [];
  return permissionRows(access).map(({ icon, title, description, paths }) => ({
    icon,
    title,
    ...(places.includes(icon) ? { reach: description, hint: paths?.join("\n") } : { hint: description }),
  }));
}

export const sensitiveAccess = (access: Permissions) => permissionRows(access).filter((row) => row.notable).length;
