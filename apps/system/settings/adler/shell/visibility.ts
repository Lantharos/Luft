import { feed } from "@lantharos/adler/shell";
import { pages, type Destination } from "../pages";
import type { Policy } from "@luft/organization/types";

/** What an organization decided, and whether this account only gets the apps chosen for it. */
export const policy = feed<Policy & { limited: boolean }>("settings.policy");

/** All that’s left in a limited account. */
const essential = new Set(["network", "network/wifi", "sound", "sound/custom"]);

export function allowedPath(path: string) {
  const { limited, settings } = policy()!;
  if (limited && !essential.has(path)) return false;
  return !settings.hidden.some((key) => path === key || path.startsWith(key + "/"));
}

export function visible(id: Destination): boolean {
  const { within, path } = pages[id];
  if (!within) return allowedPath(path ?? id);
  return allowedPath(path ?? within + "/" + id) && visible(within);
}
