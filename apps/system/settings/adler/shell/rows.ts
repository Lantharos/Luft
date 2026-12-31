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
  ["accessibility/", "accessibility"],
  ["accounts/login", "login"],
  ["accounts/signIn/method", null],
  ["accounts/signIn/password", null],
  ["accounts/signIn/", "signIn"],
  ["accounts/online/accounts", "accounts"],
  ["accounts/online/calendars", "accounts"],
  ["accounts/online/", null],
  ["accounts/", "accounts"],
  ["appearance/colors", "colors"],
  ["appearance/desktop", "desktop"],
  ["appearance/fonts", "text"],
  ["appearance/glass", "glass"],
  ["appearance/icons", "icons"],
  ["appearance/start", "gust"],
  ["appearance/text", "text"],
  ["appearance/", null],
  ["apps/startup", "startup"],
  ["apps/page", "apps"],
  ["apps/", null],
  ["audio/custom", "custom", "sound/custom"],
  ["audio/effects", "effects"],
  ["audio/notifications", "notificationSounds"],
  ["audio/", "sounds"],
  ["connections/bluetooth", "bluetooth"],
  ["connections/network/firewall", "network", "network/firewall"],
  ["connections/network/post", "network", "post"],
  ["connections/network/proxy", "network", "network/proxy"],
  ["connections/network/vpn", "network", "network/vpn"],
  ["connections/network/wifi", "network", "network/wifi"],
  ["connections/network/page", "network"],
  ["connections/network/", null],
  ["connections/pictures", null],
  ["displays/", "display"],
  ["encryption/homes", "signIn"],
  ["encryption/change", null],
  ["encryption/key", null],
  ["encryption/secureBoot", null],
  ["encryption/", "encryption"],
  ["home/", null],
  ["input/cursors/page", "pointer"],
  ["input/cursors/", null],
  ["input/mouse", "mouse"],
  ["input/pen", "pen"],
  ["input/page", null],
  ["input/drawings", null],
  ["keyboard/dictation", "dictation"],
  ["keyboard/shortcuts", "shortcuts"],
  ["keyboard/", "keyboard"],
  ["language/", "language"],
  ["lock/", "lock"],
  ["power/", "power"],
  ["printers/page", "printers"],
  ["printers/", null],
  ["privacy/keyring/page", "keyring"],
  ["privacy/keyring/ssh", "keyring"],
  ["privacy/keyring/", null],
  ["privacy/remote/", "remote"],
  ["privacy/sharing", "sharing"],
  ["privacy/", "privacy"],
  ["shared/", null],
  ["shell/", null],
  ["system/", "system"],
  ["taskbar/", "taskbar"],
  ["themes/", "themes"],
  ["updates/", "updates"],
  ["wallpaper/", "wallpaper"],
  ["windows/", "windows"],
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
