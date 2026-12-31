import { apps, createMemo, type Accessor } from "@lantharos/adler";
import { Button, colors, Empty, Failure, Icon, Loading, NavTile, Section, Spinner, t } from "@luft/kontur";
import { installedItems, searchResults, type Collection, type Item, type Section as Place } from "../catalog.ts";
import { launcher } from "../management/launcher.ts";
import { inventory, packages } from "../store/data.ts";
import { Columns } from "./columns.tsx";
import { Endless } from "./more.tsx";
import { createResults } from "./results.ts";
import { Artwork, Products, saying, washed, type ListingProps } from "./tiles.tsx";

/** The app that was most likely meant, once enough of its name is there. */
function likeliest(query: string, items: Item[]) {
  const needle = query.toLowerCase();
  const named = (matches: (name: string) => boolean) => items.find(({ name }) => matches(name.toLowerCase()));
  return named((name) => name === needle) ?? (needle.length > 2 && named((name) => name.startsWith(needle)));
}

function Match({ item, show }: { item: Item; show: (item: Item) => void }) {
  const says = saying(item);
  return (
    <view
      class="items-center gap-5 p-5 rounded-group"
      style={washed(item)}
      accessibility={{ role: "button", label: item.name }}
      onClick={() => show(item)}
    >
      <Artwork item={item} size={92} />
      <view class="flex-col grow min-w-0 gap-0.5">
        <view class="text-title font-semibold truncate">{item.name}</view>
        {says && (
          <view class="text-body truncate" style={{ color: colors.soft }}>
            {says}
          </view>
        )}
      </view>
      {() => {
        const { ready, start } = launcher(item);
        return ready && <Button primary label={t("app-open")} onClick={start} />;
      }}
    </view>
  );
}

function Packages({ items, show }: ListingProps) {
  return (
    <Columns items={items} by={(item) => item.id} most={3} narrowest={230} gap={8}>
      {(entry) => {
        const item = entry();
        return (
          <NavTile
            icon="package"
            label={item.name}
            value={saying(item)}
            trailing={item.record ? <Icon name="check" size={17} color={colors.accent} /> : undefined}
            onClick={() => show(item)}
          />
        );
      }}
    </Columns>
  );
}

interface SearchPageProps {
  section: Place;
  query: Accessor<string>;
  collection: Collection;
  show: (item: Item) => void;
}

/** Everything a search finds, on this computer and in the stores. It stays in place while the words change. */
export function SearchPage({ section, query, collection, show }: SearchPageProps) {
  const store = createResults(section, query);
  const installed = createMemo(() => installedItems(apps(), collection.items, inventory() ?? []));
  const found = createMemo(() => {
    const needle = query().toLowerCase();
    const remote = store.current()
      ? store.items()
      : store.items().filter(({ name, summary }) => (name + "\n" + summary).toLowerCase().includes(needle));
    return searchResults(query(), collection.items, installed(), remote);
  });
  const installedPackage = (item: Item) => !!item.record?.startsWith("system/");
  const all = createMemo(() => [...found().computer.filter((item) => !installedPackage(item)), ...found().items]);
  const match = createMemo(() => likeliest(query(), all()) || undefined);
  const others = createMemo(() => all().filter((item) => item !== match()));
  const system = createMemo((): Item[] => {
    const here = found().computer.filter(installedPackage);
    const reply = packages();
    if (reply?.query !== query()) return here;
    const offered = (reply.data ?? [])
      .filter((entry) => !found().packages.has(entry.package))
      .map((entry): Item => ({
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
      }));
    return [...here, ...offered];
  });
  const lookingForPackages = () => [...query()].length > 1 && packages()?.query !== query();
  const packaged = createMemo(() => system().length > 0);
  const nothing = createMemo(() => !all().length && !packaged() && !lookingForPackages());

  return (
    <Endless ready={store.hasMore} load={store.more}>
      <view class="flex-col gap-6">
        {() => {
          const item = match();
          return item && <Match item={item} show={show} />;
        }}
        {() => others().length > 0 && <Products items={others} show={show} />}
        {() => {
          const reason = store.error();
          return reason && <Failure title={t("search-apps-unavailable")} reason={reason} retry={store.retry} />;
        }}
        {() =>
          (packaged() || lookingForPackages()) && (
            <Section title={t("search-packages")}>
              {() =>
                packaged() ? (
                  <Packages items={system} show={show} />
                ) : (
                  <view class="h-16 pl-4 items-center">
                    <Spinner />
                  </view>
                )
              }
            </Section>
          )
        }
        {() => {
          const reply = packages();
          return (
            reply?.error &&
            reply.query === query() && (
              <Failure title={t("search-packages-unavailable")} reason={reply.error} retry={store.retry} />
            )
          );
        }}
        {() =>
          nothing() &&
          !store.error() &&
          (store.waiting() || !inventory() ? (
            <Loading label={t("sidebar-search")} />
          ) : (
            <Empty icon="search" title={t("search-nothing", { query: query() })} />
          ))
        }
      </view>
    </Endless>
  );
}
