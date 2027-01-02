import { restored } from "@lantharos/adler";
import { hardware, type Page } from "../commands";
import { pages, type Section } from "../pages";
import type { Tint } from "../shared/tints";
import { allowedPath, visible } from "./visibility";

export const groups: { group: Tint; ids: Section[] }[] = [
  { group: "home", ids: ["home"] },
  { group: "connections", ids: ["network", "bluetooth"] },
  { group: "devices", ids: ["display", "sounds", "power", "input"] },
  { group: "look", ids: ["appearance", "windows", "accessibility"] },
  { group: "protection", ids: ["privacy", "accounts"] },
  { group: "system", ids: ["apps", "language", "system"] },
];

export const sectionOf = (id: Page): Section => pages[id].within ?? (id as Section);
export const tintOf = (id: Page) => groups.find(({ ids }) => ids.includes(sectionOf(id)))!.group;

/** Whether this computer is known not to have what the page is about. */
export function missing(id: Page) {
  const state = hardware();
  if (!state) return false;
  if (id === "pen") return !state.pen;
  if (id === "mouse") return !state.mouse && !state.touchpad;
  return id === "bluetooth" && !state.bluetooth;
}

/** Whether to list a page. Few computers have a pen, so that one waits until it’s known. */
export const present = (id: Page) => !missing(id) && (id !== "pen" || !!hardware());

export const firstSection = () => groups.flatMap(({ ids }) => ids).find(visible);

/** What other apps and older links call a page. */
const names: Record<string, Page> = {
  "sign-in": "signIn",
  "remote-login": "remote",
  protection: "privacy",
  protections: "privacy",
  "secure-boot": "encryption",
  "update-settings": "updates",
  sound: "sounds",
  fonts: "text",
  cursors: "pointer",
  add: "accounts",
  region: "language",
  datetime: "language",
  about: "system",
  security: "privacy",
  recovery: "encryption",
  vpn: "network",
  firewall: "network",
  wifi: "network",
  ethernet: "network",
  proxy: "network",
  post: "network",
  tiling: "windows",
};

/** The page a path such as `appearance/themes` opens, or the last one shown without a path. */
export function destination(path?: string): Page | undefined {
  if (path && !allowedPath(path)) return;
  if (path === "sound/system") return visible("effects") ? "effects" : undefined;
  const name = path?.split("/").pop() ?? restored<Page>() ?? "home";
  const id = Object.hasOwn(names, name) ? names[name]! : (name as Page);
  return Object.hasOwn(pages, id) && visible(id) ? id : undefined;
}
