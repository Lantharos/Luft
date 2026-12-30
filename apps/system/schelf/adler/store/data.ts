import { formats, t } from "@luft/porcelain";
import type { Access } from "./access.ts";
import {
  after,
  createEffect,
  createSignal,
  displaysOn,
  feed,
  onCleanup,
  post,
  untrack,
  type Accessor,
  type Setter,
} from "@lantharos/adler";
import type { Item } from "../catalog.ts";

export interface Installed {
  key: string;
  id: string;
  desktop?: string;
  otherDesktops: string[];
  listing?: string;
  source: string;
  origin: string;
  installation?: "user" | "system";
  version?: string;
  name: string;
  summary?: string;
  size: number;
  icon?: string;
  path?: string;
  package?: string;
  removable: boolean;
  block?: { action: "warn" | "block"; reason: string; note?: string };
  commands: string[];
  services: { unit: string; on: boolean }[];
}
export interface Product extends Access {
  listing?: Item;
  name?: string;
  icon?: string;
  kind?: Item["kind"];
  summary?: string;
  provenance?: { origin: string; repository?: string; run?: string; commit?: string };
  replacedBy?: { app: Item; note: string };
  verified?: boolean;
  notes?: string;
  published?: string | number;
  endedChannel?: string;
  releaseChannel?: string;
  declared?: { unsandboxed?: string };
  download?: { url: string; name: string; size: number };
  withdrawn?: boolean;
  needsLuft?: string;
  needsReview?: string[];
  added?: boolean;
  disk?: number;
  description: string;
  developer?: string;
  license?: string;
  homepage?: string;
  channel?: string;
  choice?: string;
  choices?: string[];
  invited?: string[];
  screenshots?: { url: string }[];
  version?: string;
  size?: number;
  plan?: string;
  installer?: string;
}
export interface Response<T> {
  data?: T;
  error?: string;
}
export const preview = feed<boolean>("schelf.preview");
export const inventory = feed<Installed[]>("schelf.library");
export const details = feed<Response<Product> & { id: string }>("schelf.detail");
export const matches = feed<Response<Item[]> & { section: string; query: string; more: boolean }>("schelf.results");
export const discovery = feed<Response<{ popular: Item[]; updated: Item[] }>>("schelf.discovery");
export const packages = feed<Response<{ package: string; summary: string }[]> & { query: string }>("schelf.packages");

export function watchStore(reload: () => void) {
  const refreshed = feed<{ catalog: boolean }>("schelf.refreshed");
  const hour = 60 * 60 * 1000;
  let catalog = 0;
  let revocations = 0;
  createEffect(() => {
    if (preview() !== false || !displaysOn()) return;
    let cancel: () => void;
    const check = () => {
      const now = Date.now();
      if (now >= revocations || now >= catalog) {
        const full = now >= catalog;
        post("schelf.refresh", full);
        if (full) catalog = now + 6 * hour;
        revocations = now + hour;
      }
      cancel = after(Math.min(catalog, revocations) - now, check);
    };
    check();
    onCleanup(() => cancel());
  });
  createEffect(() => {
    const update = refreshed();
    if (!update) return;
    if (untrack(inventory)) post("schelf.inventory", null);
    if (update.catalog) untrack(reload);
  });
}

const images = new Map<string, [Accessor<string>, Setter<string>]>();
export function loadImages() {
  const image = feed<{ url: string; path: string }>("schelf.image");
  createEffect(() => {
    const art = image();
    if (art) images.get(art.url)?.[1](art.path);
  });
}
export function path(url: string) {
  if (!url.startsWith("https://") && !url.startsWith("bundled:")) return () => url;
  let slot = images.get(url);
  if (!slot) {
    slot = createSignal("");
    images.set(url, slot);
    post("schelf.image", url);
  }
  return slot[0];
}
export function desktop(record: Installed) {
  return record.desktop?.replace(/\.desktop$/, "") ?? record.listing ?? record.id;
}
export function size(bytes: number) {
  const unit = bytes >= 1e9 ? 3 : bytes >= 1e6 ? 2 : bytes >= 1e3 ? 1 : 0;
  return (bytes / 1000 ** unit).toFixed(unit ? 1 : 0) + " " + ["B", "kB", "MB", "GB"][unit];
}

const calendar = new Intl.DateTimeFormat(formats, { dateStyle: "medium" });
export function day(timestamp: string | number) {
  return calendar.format(typeof timestamp === "number" ? timestamp : Date.parse(timestamp));
}

export function sourceName(record: Installed) {
  const { source, origin, listing } = record;
  if (listing) return t(source === "extension" ? "source-store-extension" : "source-store");
  if (source === "appImage") return t("source-file");
  if (source === "folder") return t("source-folder");
  if (source === "storeTool") return t("source-store-tool");
  if (source === "debian") return t("source-ubuntu");
  if (source === "system") return origin === "Fedora" ? t("source-system") : t("source-system-from", { origin });
  return origin === "flathub" ? t("source-flathub") : origin;
}
