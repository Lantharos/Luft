import type { DashboardPage } from "./developer/dashboard.tsx";
import { type AppInfo } from "@lantharos/adler";
import { t } from "@luft/porcelain";

import { installedRecord } from "./management/launcher.ts";
import { desktop, type Installed } from "./store/data.ts";

export const primary = {
  discover: "compass",
  installed: "drive-harddisk",
  updates: "view-refresh",
  extensions: "application-x-addon",
};

export const categories = {
  office: "briefcase",
  graphics: "pen-tool",
  audiovideo: "clapperboard",
  game: "input-gaming",
  development: "code",
  education: "graduation-cap",
  science: "flask-conical",
  network: "web-browser",
  utility: "wrench",
  system: "preferences-system",
};

export type Section =
  keyof typeof primary | keyof typeof categories | "popular" | "updated" | "apps" | "account" | "sources" | "files";

export interface Item {
  id: string;
  name: string;
  summary: string;
  description: string;
  categories: string[];
  keywords: string[];
  icon: string;
  kind: "app" | "extension" | "installed";
  origin?: string;
  developer?: string;
  package?: string;
  record?: string;
  licence?: string;
  screenshots?: string[];
}

export interface Collection {
  items: Item[];
  backgrounds: string;
  packs: string;
  dock: string[];
}

export interface Page {
  section: Section;
  query?: string;
  product?: Item;
  dashboard?: DashboardPage;
}

export function pageTitle(page: Page): string | null {
  if (page.dashboard) return page.dashboard.title;
  if (page.product) return null;
  if (page.query) return t("title-search", { query: page.query.trim() });
  if (page.section === "files") return null;
  if (page.section === "sources") return t("title-sources");
  if (page.section === "account") return t("sidebar-account");
  if (page.section === "popular" || page.section === "updated") return t("title-" + page.section);
  if (page.section === "apps") return t("search-apps");
  return t(page.section in primary ? `title-${page.section}` : `category-${page.section}`);
}

export function installedItems(apps: AppInfo[], store: Item[], records: Installed[]): Item[] {
  const catalog = new Map(store.map((item) => [item.id, item]));
  const entries: Item[] = apps
    .filter((app) => app.launchable)
    .map(
      (app) =>
        catalog.get(app.id) ?? {
          id: app.id,
          name: app.name,
          summary: app.genericName || app.description,
          description: app.description,
          categories: app.categories,
          keywords: app.keywords,
          icon: app.icon,
          kind: "installed",
        },
    );
  const byId = new Map(entries.map((item) => [item.id, item]));
  for (const record of records) {
    const system = record.source === "system";
    const id = system ? record.id : (record.listing ?? desktop(record));
    const match = system ? undefined : (catalog.get(id) ?? byId.get(desktop(record)));
    if (!system) byId.delete(desktop(record));
    byId.set(record.key, {
      name: record.name,
      summary: record.summary ?? record.origin,
      description: "",
      categories: [],
      keywords: [],
      icon: record.icon ?? "",
      ...match,
      id,
      kind: record.source === "extension" ? "extension" : record.listing ? "app" : (match?.kind ?? "installed"),
      record: record.key,
    });
  }
  return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export function results(section: Section, store: Item[], installed: Item[]): Item[] {
  if (section === "extensions") return store.filter((item) => item.kind === "extension");
  if (section === "apps") return store.filter((item) => item.kind === "app");

  const known = new Set(store.map((item) => item.id));
  const all = [...store, ...installed.filter((item) => !known.has(item.id))];
  return all.filter((item) => item.categories.some((category) => category.toLowerCase() === section));
}

export function searchResults(query: string, store: Item[], installed: Item[], remote: Item[]) {
  const needle = query.toLowerCase();
  const matches = (text: string) => text.toLowerCase().includes(needle);
  const metadata = (item: Item) => matches(item.summary) || matches(item.id) || item.keywords.some(matches);
  const computer = new Map<string, Item>();
  const packages = new Set<string>();
  const exact: Item[] = [];
  const named: Item[] = [];
  const related: Item[] = [];
  for (const item of installed) {
    const record = installedRecord(item);
    const name = item.record && record ? record.name : item.name;
    if (!matches(name) && !metadata(item)) continue;
    const key = record?.key ?? item.id;
    if (record?.source === "system") packages.add(record.id);
    const entry = item.record && record ? { ...item, name, icon: record.icon || item.icon } : item;
    if (!computer.has(key) || item.record) computer.set(key, entry);
  }
  for (const item of computer.values()) {
    const name = item.name.toLowerCase();
    if (name === needle) exact.push(item);
    else if (name.includes(needle)) named.push(item);
    else related.push(item);
  }
  const local = store.filter((item) => matches(item.name) || metadata(item));
  const items = combined(local, remote).filter((item) => {
    if (item.package) packages.add(item.package);
    return !computer.has(installedRecord(item)?.key ?? item.id);
  });
  return { items, computer: [...exact, ...named, ...related], packages };
}

export function combined(local: Item[], remote: Item[]) {
  const merged = new Map(local.map((item) => [item.id, item]));
  for (const entry of remote) {
    const existing = merged.get(entry.id);
    if (existing?.kind === "installed") continue;
    merged.set(entry.id, { ...entry, keywords: [], categories: [], description: "", ...existing });
  }
  return [...merged.values()];
}
