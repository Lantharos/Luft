import { localized, t } from "@lantharos/kontur";
import type { Access } from "./access.ts";
import { after, createEffect, createSignal, onCleanup, untrack } from "@lantharos/adler";
import { displaysOn, feed, post } from "@lantharos/adler/shell";
import type { Item } from "../catalog.ts";
import type { Block } from "../product/formatted.tsx";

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
export interface Screenshot {
  url: string;
  scheme?: "light" | "dark" | null;
  caption?: string | null;
}
export interface Product extends Access {
  listing?: Item;
  name?: string;
  icon?: string;
  kind?: Item["kind"];
  summary?: string;
  provenance?: { origin: string; repository?: string; run?: string; commit?: string };
  replacedBy?: { app: Item; note: string };
  /** Whether its store checked who made it, or as whom. */
  verified?: boolean | string;
  notes?: Block[];
  published?: string | number;
  endedChannel?: string;
  releaseChannel?: string;
  declared?: { unsandboxed?: string };
  download?: { url: string; name: string; size: number };
  withdrawn?: boolean;
  /** The oldest version of Luft it runs on. */
  luft?: string;
  needsLuft?: string;
  needsReview?: string[];
  added?: boolean;
  disk?: number;
  description: Block[];
  developer?: string;
  license?: string;
  homepage?: string;
  channel?: string;
  choice?: string;
  choices?: string[];
  invited?: string[];
  screenshots?: Screenshot[];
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
/** What the first page of the store shows. */
type Front = Record<"featured" | "suggested" | "popular" | "desktop" | "updated", Item[]>;
export const discovery = feed<Response<Front>>("schelf.discovery");

const [catalog, renew] = createSignal(0);
/** Counts up each time a newer list of apps arrives. */
export const catalogAge = catalog;

export function watchStore() {
  const refreshed = feed<{ catalog: boolean }>("schelf.refreshed");
  const hour = 60 * 60 * 1000;
  let listing = 0;
  let revocations = 0;
  createEffect(() => {
    if (preview() !== false || !displaysOn()) return;
    let cancel: () => void;
    const check = () => {
      const now = Date.now();
      if (now >= revocations || now >= listing) {
        const full = now >= listing;
        post("schelf.refresh", full);
        if (full) listing = now + 6 * hour;
        revocations = now + hour;
      }
      cancel = after(Math.min(listing, revocations) - now, check);
    };
    check();
    onCleanup(() => cancel());
  });
  createEffect(() => {
    const update = refreshed();
    if (!update) return;
    if (untrack(inventory)) post("schelf.inventory", null);
    if (update.catalog) renew((age) => age + 1);
  });
}

export function desktop(record: Installed) {
  return record.desktop?.replace(/\.desktop$/, "") ?? record.listing ?? record.id;
}

const calendar = localized((formats) => new Intl.DateTimeFormat(formats, { dateStyle: "medium" }));
export function day(timestamp: string | number) {
  return calendar().format(typeof timestamp === "number" ? timestamp : Date.parse(timestamp));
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
