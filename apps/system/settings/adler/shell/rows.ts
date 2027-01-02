import type { Destination } from "../pages";

/** A setting that search can find. */
export interface Row {
  id: Destination;
  title: string;
  /** The part of the page to open, by the name organizations hide it with. */
  path?: string;
}

const PAGES = new URL("../", import.meta.url).pathname;

/** The page each file’s settings are on. The first match counts, and `null` leaves out dialogs and shared parts. */
const FILES: [prefix: string, id: Destination | null, path?: string][] = [
  ["connections/bluetooth", "bluetooth"],
  ["connections/network/firewall", "network", "network/firewall"],
  ["connections/network/post", "network", "post"],
  ["connections/network/proxy", "network", "network/proxy"],
  ["connections/network/vpn", "network", "network/vpn"],
  ["connections/network/wifi", "network", "network/wifi"],
  ["connections/network/page", "network"],
  ["connections/network/", null],
  ["connections/pictures", null],
  ["devices/audio/custom", "custom", "sound/custom"],
  ["devices/audio/effects", "effects"],
  ["devices/audio/notifications", "notificationSounds"],
  ["devices/audio/", "sounds"],
  ["devices/displays/", "display"],
  ["devices/input/cursors/page", "pointer"],
  ["devices/input/cursors/", null],
  ["devices/input/mouse", "mouse"],
  ["devices/input/pen", "pen"],
  ["devices/input/page", null],
  ["devices/input/drawings", null],
  ["devices/keyboard/dictation", "dictation"],
  ["devices/keyboard/shortcuts", "shortcuts"],
  ["devices/keyboard/", "keyboard"],
  ["devices/power/", "power"],
  ["devices/printers/page", "printers"],
  ["devices/printers/", null],
  ["home/", null],
  ["personalization/accessibility/", "accessibility"],
  ["personalization/appearance/colors", "colors"],
  ["personalization/appearance/desktop", "desktop"],
  ["personalization/appearance/fonts", "text"],
  ["personalization/appearance/glass", "glass"],
  ["personalization/appearance/icons", "icons"],
  ["personalization/appearance/start", "gust"],
  ["personalization/appearance/text", "text"],
  ["personalization/appearance/", null],
  ["personalization/lock/", "lock"],
  ["personalization/taskbar/", "taskbar"],
  ["personalization/themes/", "themes"],
  ["personalization/wallpaper/", "wallpaper"],
  ["personalization/windows/", "windows"],
  ["protection/encryption/homes", "signIn"],
  ["protection/encryption/change", null],
  ["protection/encryption/key", null],
  ["protection/encryption/secureBoot", null],
  ["protection/encryption/", "encryption"],
  ["protection/privacy/keyring/page", "keyring"],
  ["protection/privacy/keyring/ssh", "keyring"],
  ["protection/privacy/keyring/", null],
  ["protection/privacy/remote/", "remote"],
  ["protection/privacy/sharing", "sharing"],
  ["protection/privacy/", "privacy"],
  ["shared/", null],
  ["shell/", null],
  ["system/accounts/login", "login"],
  ["system/accounts/signIn/method", null],
  ["system/accounts/signIn/password", null],
  ["system/accounts/signIn/", "signIn"],
  ["system/accounts/online/accounts", "accounts"],
  ["system/accounts/online/calendars", "accounts"],
  ["system/accounts/online/", null],
  ["system/accounts/", "accounts"],
  ["system/apps/startup", "startup"],
  ["system/apps/page", "apps"],
  ["system/apps/", null],
  ["system/language/", "language"],
  ["system/computer/", "system"],
  ["system/updates/", "updates"],
];

const TAG = /<([A-Z]\w*)\b/g;
const NAMED = /\b(?:label|title|id)=\{?(?:t\(|(text)\()?"([a-z0-9-]+)"/g;
/** Such as `toggleTile("mouse.natural-scroll", "settings-mouse-natural-scrolling", "move")`. */
const HELPER = /\b[a-z]\w*\(\s*"[^"]+",\s*(?:t\()?"(settings-[a-z0-9-]+)"/g;
/** The name of a tile that draws its own. */
const DRAWN = /font-medium[^"]*">\{t\("([a-z0-9-]+)"/g;
const PREFIX = /\btext = \([^)]*\) =>\s*t\("(settings-[a-z-]+-)"/;
const SHOWN = new Set([
  "Delay",
  "FieldRow",
  "FigureTile",
  "LinkRow",
  "NavTile",
  "PictureTile",
  "Row",
  "Section",
  "Segmented",
  "Select",
  "SelectRow",
  "SelectTile",
  "SliderTile",
  "Switch",
  "SwitchRow",
  "SystemSwitch",
  "SystemTile",
  "ToggleTile",
  "ValueRow",
]);

function titles(source: string, prefix: string) {
  const tags = [...source.matchAll(TAG)];
  const named = [...source.matchAll(NAMED)]
    .filter(({ index }) => SHOWN.has(tags.findLast((tag) => tag.index < index)?.[1] ?? ""))
    .map(([, short, key]) => (short ? prefix + key : key!));
  const drawn = [HELPER, DRAWN].flatMap((pattern) => Array.from(source.matchAll(pattern), ([, key]) => key!));
  return [...named, ...drawn].filter((key) => key.startsWith("settings-"));
}

export async function rows(): Promise<Row[]> {
  const files = [...new Bun.Glob("*/**/*.{ts,tsx}").scanSync(PAGES)].filter((file) => !file.endsWith("/types.ts")).sort();
  const sources = new Map(await Promise.all(files.map(async (file) => [file, await Bun.file(PAGES + file).text()] as const)));
  const found = files.flatMap((file) => {
    const match = FILES.find(([prefix]) => file.startsWith(prefix));
    if (!match) throw new Error(`Search doesn’t know which page ${file} is on. Add it to shell/rows.ts.`);
    const [, id, path] = match;
    if (!id) return [];
    const folder = file.slice(0, file.lastIndexOf("/") + 1);
    const prefix =
      [file, ...files.filter((other) => other.startsWith(folder))]
        .map((other) => PREFIX.exec(sources.get(other)!)?.[1])
        .find(Boolean) ?? "";
    return titles(sources.get(file)!, prefix).map((title) => ({ id, title, path }));
  });
  const add = { id: "accounts", title: "settings-page-add-account", path: "accounts/add" } as const;
  return [...new Map([...found, add].map((row) => [row.id + " " + row.title, row])).values()];
}
