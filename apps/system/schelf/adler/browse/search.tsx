import type { Accessor, Child } from "@lantharos/adler";
import { Button, Spinner, t } from "@luft/porcelain";
import type { Item, Page } from "../catalog.ts";
import { installedRecord } from "../management/launcher.ts";
import { packages } from "../store/data.ts";
import { CollectionResults } from "./collection.tsx";
import { Packages, Products, type ListingProps } from "./tiles.tsx";

function sourceName(item: Item) {
  const record = installedRecord(item);
  if (!record) return item.summary;
  const { source, origin, listing } = record;
  if (listing) return t(source === "extension" ? "source-store-extension" : "source-store");
  if (source === "appImage") return t("source-file");
  if (source === "folder") return t("source-folder");
  if (source === "storeTool") return t("source-store-tool");
  if (source === "debian") return t("source-ubuntu");
  if (source === "system") return origin === "Fedora" ? t("source-system") : t("source-system-from", { origin });
  return origin === "flathub" ? t("source-flathub") : origin;
}

function Group({ title, children }: { title: string; children: Child }) {
  return (
    <view class="flex-col gap-2.5">
      <view class="text-[17px] font-semibold text-text pl-1" accessibility={{ role: "heading" }}>
        {title}
      </view>
      {children}
    </view>
  );
}

export function ComputerMatches({
  items,
  show,
  limit,
  more,
}: ListingProps & { limit: Accessor<number>; more: () => void }) {
  return (
    <Group title={t("search-on-computer")}>
      {() => <Products items={items.slice(0, limit())} show={show} caption={sourceName} />}
      {() =>
        items.length > limit() && (
          <view class="justify-center">
            <Button label={t("store-more")} onClick={more} />
          </view>
        )
      }
    </Group>
  );
}

export function StoreMatches({ items, show, page }: ListingProps & { page: Page }) {
  const groups = new Map<Item["kind"], Item[]>();
  for (const item of items) {
    const group = groups.get(item.kind);
    if (group) group.push(item);
    else groups.set(item.kind, [item]);
  }
  return (
    <>
      {[...groups].map(([kind, matches]) => (
        <Group title={t(kind === "extension" ? "search-extensions" : "search-apps")}>
          <CollectionResults items={matches} show={show} page={page} />
        </Group>
      ))}
    </>
  );
}

export function packageMatches(query: string, listed: Set<string>, show: ListingProps["show"]) {
  if ([...query].length < 2) return null;
  const result = packages();
  const system = result?.query === query ? result : undefined;
  const items: Item[] =
    system?.data
      ?.filter((entry) => !listed.has(entry.package))
      .map((entry) => ({
        id: "package/" + entry.package,
        name: entry.package,
        summary: entry.summary,
        icon: "",
        kind: "app",
        origin: "fedora",
        package: entry.package,
        description: "",
        keywords: [],
        categories: [],
      })) ?? [];
  if (system && !system.error && !items.length) return null;
  return (
    <Group title={t("search-packages")}>
      {!system ? (
        <Spinner />
      ) : system.error ? (
        <view class="text-sm text-muted">{t("search-packages-failed", { error: system.error })}</view>
      ) : (
        <Packages items={items} show={show} />
      )}
    </Group>
  );
}
