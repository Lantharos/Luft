import type { Access } from "./access.ts";
import { createEffect, createSignal, feed, post, type Accessor, type Setter } from "@lantharos/adler";
import type { Item } from "../catalog.ts";

export interface Installed {
  key: string;
  id: string;
  desktop?: string;
  listing?: string;
  source: string;
  origin: string;
  version?: string;
  name: string;
  summary?: string;
  size: number;
  icon?: string;
  path?: string;
  package?: string;
}
export interface Product extends Access {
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
  plan: string;
  installable?: boolean;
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
const images = new Map<string, [Accessor<string>, Setter<string>]>();
export function loadImages() {
  const image = feed<{ url: string; path: string }>("schelf.image");
  createEffect(() => {
    const art = image();
    if (art) images.get(art.url)?.[1](art.path);
  });
}
export function path(url: string) {
  if (!url.startsWith("https://")) return () => url;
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
