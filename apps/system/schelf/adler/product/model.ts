import { createMemo, post, scheme, untrack } from "@lantharos/adler";
import { t } from "@luft/kontur";
import type { Item } from "../catalog.ts";
import { installedRecord, launcher } from "../management/launcher.ts";
import type { Access } from "../store/access.ts";
import { details, inventory, sourceName, type Installed, type Product as Page } from "../store/data.ts";
import { confirm } from "../store/review.tsx";

const entities: Record<string, string> = { amp: "&", quot: '"', "#39": "'", apos: "'", lt: "<", gt: ">", nbsp: " " };

function plain(text: string) {
  const markup = /<\/?(p|ul|ol|li)\b/i.test(text);
  return (markup ? text.replace(/\s+/g, " ") : text)
    .replace(/<li[^>]*>\s*/gi, "• ")
    .replace(/\s*<(\/li|br\s*\/?)>\s*/gi, "\n")
    .replace(/\s*<\/(p|ul|ol|h[1-6])>\s*/gi, "\n\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&(#39|\w+);/g, (whole, name) => entities[name] ?? whole)
    .replace(/^[ \t]+/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function sourceOf(item: Item, page?: Page, record?: Installed) {
  if (record) return sourceName(record);
  if (item.origin === "flathub") return t("source-flathub");
  if (item.origin === "fedora") return page?.added ? t("installed-sources") : "Fedora";
  return item.kind === "installed" ? undefined : t("source-store");
}

/** What a store knows an app by, if it’s from one. */
function listingOf(item: Item) {
  if (item.kind !== "installed") return item.id;
  const record = installedRecord(item);
  if (record?.source === "flatpak" && record.origin === "flathub") return record.id;
  if (record?.source === "system" && record.origin === "Fedora") return "package/" + record.id;
}

/** Everything there is to say about one app, from its store and from this computer. */
export function createProduct(base: Item) {
  const listing = untrack(() => listingOf(base));
  const ask = () => post("schelf.product", listing);
  if (listing) ask();
  const response = createMemo(() => {
    const reply = details();
    return listing && reply?.id === listing ? reply : undefined;
  });
  const page = createMemo(() => response()?.data);
  const item = createMemo((): Item => {
    const data = page();
    const listing = data?.listing ?? data;
    if (!listing?.name) return base;
    return {
      ...base,
      name: listing.name,
      icon: base.icon || listing.icon || "",
      summary: base.summary || listing.summary || "",
      kind: listing.kind ?? base.kind,
      origin: data?.listing?.origin ?? base.origin,
      package: data?.listing?.package ?? base.package,
    };
  });
  const start = createMemo(() => launcher(item()));
  const record = createMemo(() => start().record);
  const source = createMemo(() => sourceOf(item(), page(), record()));
  const access = createMemo((): Access => {
    const data = page();
    return {
      access: data?.access,
      extension: data?.extension,
      inShell: data?.inShell,
      fullAccess: item().origin === "fedora" || (!!data?.installer && !data.access && !data.extension),
      reason: data?.declared?.unsandboxed,
    };
  });
  const restricted = createMemo(() => {
    const data = page();
    return !!(data?.withdrawn || data?.replacedBy || data?.needsLuft || data?.needsReview?.length);
  });
  const download = createMemo(() => {
    const url = page()?.download?.url;
    return !restricted() && url?.startsWith("https://") ? url : undefined;
  });
  const developer = createMemo(() => page()?.developer ?? page()?.listing?.developer ?? item().developer);
  const summary = createMemo(() => {
    const { summary, name } = item();
    return summary !== name && summary !== source() && summary !== record()?.origin ? summary : "";
  });
  const description = createMemo(() => {
    const text = plain(page()?.description || item().description || "");
    const body = text.startsWith(summary() + "\n") ? text.slice(summary().length).trim() : text;
    return body === item().summary || body === item().name ? "" : body;
  });
  const screenshots = createMemo(() => {
    const own = item().screenshots;
    const urls = own?.length ? own : (page()?.screenshots ?? []).map((shot) => shot.url);
    const mine = (url: string) => Number(url.endsWith(`/${scheme()}.webp`));
    return urls
      .filter((url) => /^(https:\/\/|bundled:)/.test(url))
      .sort((a, b) => mine(b) - mine(a))
      .join("\n");
  });
  return {
    id: base.id,
    item,
    page,
    record,
    start,
    source,
    access,
    download,
    developer,
    summary,
    description,
    /** Its screenshots, the ones in the colours in use first. */
    images: () => screenshots().split("\n").filter(Boolean),
    ask,
    error: createMemo(() => response()?.error),
    /** Whether the store and this computer have both answered. */
    known: createMemo(() => !!inventory() && (!listing || !!record() || !!response())),
    pulled: createMemo(() => record()?.block?.action === "block"),
    version: createMemo(() => record()?.version ?? page()?.version),
    channels: createMemo(() => {
      const choices = page()?.choices;
      return !!choices && choices.length > 1;
    }),
    unreleased: createMemo(
      () => !!page() && !start().ready && !record() && !page()!.plan && !download() && !restricted(),
    ),
    install: () =>
      confirm({
        kind: "install",
        name: item().name,
        key: page()!.plan!,
        source: source(),
        size: page()!.size,
        ...access(),
      }),
  };
}

export type Product = ReturnType<typeof createProduct>;
