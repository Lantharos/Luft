import { t, type PlainMessageId } from "@lantharos/kontur";
import { hardware, policy, type Page } from "../commands";
import { pages } from "../pages";
import type { Row } from "./rows";
import { present } from "./sections";
import { allowedPath, visible } from "./visibility";

/** Every setting’s name, found in the pages’ source while building. */
declare const settingsRows: (Row & { english: string })[];

export interface SearchRow {
  id: Page;
  title: string;
  key: string;
  terms: string;
  path?: string;
}

const battery = ["health", "limit", "limit-applied", "show-percentage", "saver-low-battery", "suspend-battery"];

/** Whether this computer has what the setting is about. */
function settingPresent(key: string) {
  const state = hardware();
  if (!state) return true;
  if (key.startsWith("settings-mouse-touchpad")) return state.touchpad;
  if (key.startsWith("settings-mouse-") && key !== "settings-mouse-speed") return state.mouse;
  if (key.startsWith("settings-keyboard-copilot")) return state.copilotKey;
  if (key.startsWith("settings-network-wifi")) return state.wifi;
  if (key.startsWith("settings-power-") && battery.includes(key.slice("settings-power-".length))) return state.battery;
  return true;
}

/** A string’s text, or nothing when there is no such string. */
function text(key: string) {
  const found = t(key as PlainMessageId);
  return found === key ? "" : found;
}

const related: Record<string, string> = { wifi: "network/wifi", post: "post" };
const networkParts = ["wifi", "ethernet", "vpn", "firewall", "proxy"] as const;

function pageTerms(id: Page) {
  const { title, finds = [] } = pages[id];
  const keys = [
    title,
    ...finds.filter((key) => !related[key] || allowedPath(related[key])).map((key) => "settings-page-" + key),
  ];
  const terms = keys.flatMap((key) => [text(key), text(key + ".keywords")]).filter(Boolean);
  if (id !== "network") return terms.join(" ").toLocaleLowerCase();
  const hidden = networkParts
    .filter((key) => !allowedPath("network/" + key))
    .flatMap((key) => [key, t(`settings-page-${key}`).toLocaleLowerCase()]);
  return terms
    .join(", ")
    .toLocaleLowerCase()
    .split(",")
    .filter((word) => !hidden.includes(word.trim()))
    .join(" ");
}

function indexRows() {
  const seen = new Set<string>();
  const rows: SearchRow[] = [];
  for (const { id, path, title: key, english } of settingsRows) {
    if (!visible(id) || (path && !allowedPath(path))) continue;
    const title = text(key);
    const identity = id + " " + title;
    if (!title || title.includes("{$") || seen.has(identity)) continue;
    seen.add(identity);
    rows.push({ id, path, title, key, terms: [title, english, text(key + ".keywords")].join(" ").toLocaleLowerCase() });
  }
  return rows;
}

const indexPages = () => (Object.keys(pages) as Page[]).filter(visible).map((id) => ({ id, terms: pageTerms(id) }));

/** Finds pages and single settings by name, in this language and in English. */
export function createSearch(titleOf: (id: Page) => string) {
  let index: { pages: ReturnType<typeof indexPages>; rows: SearchRow[] } | undefined;
  let lastPolicy = policy();
  return (term: string): { ids: Page[]; rows: SearchRow[] } => {
    if (policy() !== lastPolicy) index = undefined;
    lastPolicy = policy();
    if (!term) return { ids: [], rows: [] };
    index ??= { pages: indexPages(), rows: indexRows() };
    const words = term.split(/\s+/);
    const rows = index.rows.filter(
      ({ id, key, title, terms }) =>
        words.every((word) => terms.includes(word)) && present(id) && settingPresent(key) && titleOf(id) !== title,
    );
    const specific = new Set(rows.map(({ id }) => id));
    const ids = index.pages
      .filter(
        ({ id, terms }) =>
          present(id) &&
          (titleOf(id).toLocaleLowerCase().includes(term) || (!specific.has(id) && terms.includes(term))),
      )
      .map(({ id }) => id);
    return { ids, rows };
  };
}
