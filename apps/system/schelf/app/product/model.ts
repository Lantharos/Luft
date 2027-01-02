import { createMemo, createResource, scheme, untrack } from "@lantharos/adler";
import { t } from "@lantharos/kontur";
import type { Item } from "../catalog.ts";
import {
  followChannel,
  inventory,
  product as readProduct,
  type Entry,
  type Product as Page,
  type Screenshot,
} from "../commands.ts";
import { installedRecord, launcher } from "../management/launcher.ts";
import type { Access } from "../store/access.ts";
import { sourceName } from "../store/data.ts";
import { confirm } from "../store/review.tsx";
import { paragraph, plain } from "./formatted.tsx";

function sourceOf(item: Item, page?: Page, record?: Entry) {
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
  const page = createResource(() => listing, readProduct);
  const failure = page.error;
  const item = createMemo((): Item => {
    const listed = page()?.listing;
    if (!listed) return base;
    const { name, kind, origin } = listed;
    return {
      ...base,
      name,
      kind,
      origin,
      icon: base.icon || listed.icon,
      summary: base.summary || listed.summary,
      package: listed.package ?? base.package,
    };
  });
  const start = createMemo(() => launcher(item()));
  const record = createMemo(() => start().record);
  const source = createMemo(() => sourceOf(item(), page(), record()));
  const access = createMemo((): Access => {
    const { access, extension, inShell, fullAccess, reason } = page() ?? {};
    return { access, extension, inShell, fullAccess: fullAccess ?? item().origin === "fedora", reason };
  });
  const restricted = createMemo(() => {
    const data = page();
    return !!(data?.withdrawn || data?.replacedBy || data?.needsLuft || data?.needsReview.length);
  });
  const download = createMemo(() => {
    const url = page()?.download;
    return !restricted() && url?.startsWith("https://") ? url : undefined;
  });
  const developer = createMemo(() => page()?.developer ?? page()?.listing?.developer ?? item().developer);
  const summary = createMemo(() => {
    const { summary, name } = item();
    return summary !== name && summary !== source() && summary !== record()?.origin ? summary : "";
  });
  const description = createMemo(() => {
    const { name, summary, description = "" } = item();
    const told = page()?.description;
    const blocks = told?.length ? told : paragraph(description);
    const known = blocks[0] && [name, summary].includes(plain(blocks[0].spans));
    return known ? blocks.slice(1) : blocks;
  });
  const screenshots = createMemo(() => {
    const shots = (page()?.screenshots ?? []).filter((shot) => shot.url.startsWith("https://"));
    const fitting = (shot: Screenshot) => Number((shot.scheme ?? "light") === scheme());
    return JSON.stringify(shots.sort((a, b) => fitting(b) - fitting(a)));
  });
  const images = createMemo((): Screenshot[] => JSON.parse(screenshots()));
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
    images,
    retry: page.reload,
    error: createMemo(() => failure()?.message),
    /** Whether the store and this computer have both answered. */
    known: createMemo(() => !!inventory() && (!listing || !!record() || !!page() || !!failure())),
    pulled: createMemo(() => record()?.block?.action === "block"),
    version: createMemo(() => record()?.version ?? page()?.version),
    channels: createMemo(() => (page()?.choices.length ?? 0) > 1),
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
    /** Gets its releases from another channel from now on. */
    async follow(channel: string) {
      await followChannel(base.id, channel);
      page.reload();
    },
  };
}

export type Product = ReturnType<typeof createProduct>;
