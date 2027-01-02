import { policy, type Page } from "../commands";
import { pages } from "../pages";

/** All that’s left in a limited account. */
const essential = new Set(["network", "network/wifi", "sound", "sound/custom"]);

/** Whether an organization lets people see a part of Settings. */
export function allowedPath(path: string) {
  const { limited, settings } = policy();
  if (limited && !essential.has(path)) return false;
  return !settings.hidden.some((key) => path === key || path.startsWith(key + "/"));
}

export function visible(id: Page): boolean {
  const { within, path } = pages[id];
  if (!within) return allowedPath(path ?? id);
  return allowedPath(path ?? within + "/" + id) && visible(within);
}
