import { after, createEffect, createSignal, onCleanup, windowShown } from "@lantharos/adler";
import { localized, t } from "@lantharos/kontur";
import { preview, refreshCatalog, type Entry } from "../commands.ts";

const HOUR = 60 * 60 * 1000;
/** How often the lists of apps are fetched. What was pulled from the store is checked every hour. */
const LISTINGS = 6 * HOUR;

const [catalog, renew] = createSignal(0);
/** Counts up each time a newer list of apps arrives. */
export const catalogAge = catalog;

/** Keeps the lists of apps fresh while the window can be seen. */
export function watchStore() {
  let listings = 0;
  let revocations = 0;
  createEffect(() => {
    if (preview() || !windowShown()) return;
    let cancel: () => void;
    const check = () => {
      const now = Date.now();
      if (now >= revocations || now >= listings) {
        const full = now >= listings;
        if (full) listings = now + LISTINGS;
        revocations = now + HOUR;
        void refreshCatalog(full).then((newer) => newer && renew((age) => age + 1));
      }
      cancel = after(Math.min(listings, revocations) - now, check);
    };
    check();
    onCleanup(() => cancel());
  });
}

/** What an app’s menu entry is called, without `.desktop`. */
export const entryName = (file: string) => file.replace(/\.desktop$/, "");

export const desktop = (record: Entry) =>
  record.desktop ? entryName(record.desktop) : (record.listing ?? record.id);

const calendar = localized((formats) => new Intl.DateTimeFormat(formats, { dateStyle: "medium" }));
export function day(timestamp: string | number) {
  return calendar().format(typeof timestamp === "number" ? timestamp : Date.parse(timestamp));
}

export function sourceName({ source, origin, listing }: Entry) {
  if (listing) return t(source === "extension" ? "source-store-extension" : "source-store");
  if (source === "appImage") return t("source-file");
  if (source === "folder") return t("source-folder");
  if (source === "storeTool") return t("source-store-tool");
  if (source === "debian") return t("source-ubuntu");
  if (source === "system") return origin === "Fedora" ? t("source-system") : t("source-system-from", { origin });
  return origin === "flathub" ? t("source-flathub") : origin;
}
