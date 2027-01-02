import { createMemo, scheme, untrack } from "@lantharos/adler";
import { post } from "@lantharos/adler/shell";
import { t } from "@lantharos/kontur";
import type { Item } from "../catalog.ts";
import { installedRecord, launcher } from "../management/launcher.ts";
import type { Access } from "../store/access.ts";
import {
  details,
  inventory,
  sourceName,
  type Installed,
  type Product as Page,
  type Screenshot,
} from "../store/data.ts";
import { confirm } from "../store/review.tsx";
import { paragraph, plain } from "./formatted.tsx";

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
