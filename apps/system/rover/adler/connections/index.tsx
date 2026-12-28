import { untrack } from "@lantharos/adler";
import type { Browser, Entry } from "../model.ts";
import { panel } from "./state.tsx";
import { openCloud, cloudItems } from "./cloud.tsx";
import { unlock, vaultItems } from "./vault.tsx";
export { CloudDrives, cloudListing, isCloudDocument, documentShortcut, CloudMark } from "./cloud.tsx";
export function ConnectionDialogs({ app }: { app: Browser }) {
  return () => {
    const render = panel();
    return render && untrack(() => render(app));
  };
}
export function openLocked(entry: Entry) {
  if (openCloud(entry)) return true;
  if (!entry.locked) return false;
  unlock(entry);
  return true;
}
export function connectionItems(app: Browser, entries: Entry[]) {
  return [...cloudItems(app, entries), ...vaultItems(app, entries)];
}
