import { type AppInfo } from "@lantharos/adler";
import { t } from "@luft/porcelain";

export const primary = {
  discover: "compass",
  installed: "drive-harddisk",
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

export type Section = keyof typeof primary | keyof typeof categories | "apps";

export interface Item {
  id: string;
  name: string;
  summary: string;
  description: string;
  categories: string[];
  keywords: string[];
  icon: string;
  kind: "app" | "extension" | "installed";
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
}

export function pageTitle(page: Page): string {
  if (page.product) return page.product.name;
  if (page.query) return t("title-search", { query: page.query.trim() });
  if (page.section === "apps") return t("search-apps");
  return t(page.section in primary ? `title-${page.section}` : `category-${page.section}`);
}

export function installedItems(apps: AppInfo[], store: Item[]): Item[] {
  const catalog = new Map(store.map((item) => [item.id, item]));
  return apps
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
}

export function results({ section, query }: Page, store: Item[], installed: Item[]): Item[] {
  if (section === "installed" && !query) return installed;
  if (section === "extensions" && !query) return store.filter((item) => item.kind === "extension");
  if (section === "apps" && !query) return store.filter((item) => item.kind === "app");

  const all = [...store, ...installed.filter((item) => item.kind === "installed")];
  if (query) {
    const needle = query.trim().toLowerCase();
    return all.filter((item) =>
      [item.name, item.summary, item.id, ...item.keywords].some((text) => text.toLowerCase().includes(needle)),
    );
  }
  return all.filter((item) => item.categories.some((category) => category.toLowerCase() === section));
}
