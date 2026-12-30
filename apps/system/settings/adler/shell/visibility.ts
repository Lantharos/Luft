import { feed } from "@lantharos/adler";
import { pages, type Destination } from "../pages";

interface Policy {
  hidden: string[];
  oneApp: boolean;
  oneAppAccounts: string[];
  kiosk: string | null;
  language: string | null;
  timezone: string | null;
}

export const policy = feed<Policy>("settings.policy");

/** All that’s left in an account that gets only the apps chosen for it. */
const limited = new Set(["network", "network/wifi", "sound", "sound/custom"]);

export function allowedPath(path: string) {
  const { oneApp, hidden } = policy()!;
  if (oneApp && !limited.has(path)) return false;
  return !hidden.some((key) => path === key || path.startsWith(key + "/"));
}

export function visible(id: Destination): boolean {
  const { within, path } = pages[id];
  if (!within) return allowedPath(path ?? id);
  return allowedPath(path ?? within + "/" + id) && visible(within);
}
