import type { Entry } from "../commands.ts";
import { encryptionItems, openEncrypted } from "../encryption/index.ts";
import type { Browser } from "../model.ts";
import { cloudItems, openCloud } from "./cloud.tsx";

export { CloudDrives, cloudListing, isCloudDocument, documentShortcut, CloudMark } from "./cloud.tsx";

/** Opens what an app can’t open by itself, and says whether it did. */
export function openLocked(app: Browser, entry: Entry) {
  if (openCloud(entry)) return true;
  if (!entry.locked) return false;
  openEncrypted(app, entry);
  return true;
}

export function connectionItems(app: Browser, entries: Entry[]) {
  return [...cloudItems(app, entries), encryptionItems(app, entries)];
}
