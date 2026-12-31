import { apps, createMemo, untrack, type Accessor } from "@lantharos/adler";
import { Button, colors, Empty, Failure, Loading, t } from "@luft/kontur";
import {
  combined,
  installedItems,
  matching,
  searchesInstalled,
  type Collection,
  type Item,
  type Section,
} from "../catalog.ts";
import { launcher } from "../management/launcher.ts";
import { inPackages } from "../management/library.ts";
import { inventory } from "../store/data.ts";
import { InstalledTiles } from "./installed.tsx";
import { Endless } from "./more.tsx";
import { Preview } from "./preview.tsx";
import { createResults } from "./results.ts";
import { Artwork, Products, saying, washed } from "./tiles.tsx";

/** How many results still leave room for a closer look at the first. */
const FEW = 11;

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

interface SearchPageProps {
  section: Section;
  query: Accessor<string>;
  collection: Collection;
  show: (item: Item) => void;
  searchStore: () => void;
}

/** What a search finds. It stays in place while the words change. */
export function SearchPage(props: SearchPageProps) {
  return searchesInstalled(props.section) ? <InstalledSearch {...props} /> : <StoreSearch {...props} />;
}

/** The app to look at closely while a search finds little else. Which it is only changes once an answer is in. */
function createFocus(query: Accessor<string>, found: Accessor<Item[]>, settled: Accessor<boolean>) {
  let last = false;
  const near = createMemo(() => (settled() ? (last = found().length > 0 && found().length <= FEW) : last));
  const match = createMemo(() => likeliest(query(), found()) || (near() ? found()[0] : undefined));
  const id = createMemo(() => match()?.id);
  return {
    match,
    others: createMemo(() => found().filter((item) => item !== match())),
    /** The preview or, when there’s a lot more to see, a wide tile. */
    view: (show: (item: Item) => void) => () => {
      if (!id()) return null;
      const item = untrack(match)!;
      return near() ? <Preview item={item} show={show} /> : <Match item={item} show={show} />;
    },
  };
}

function InstalledSearch({ query, collection, show, searchStore }: SearchPageProps) {
  const installed = createMemo(() =>
    installedItems(apps(), collection.items, inventory() ?? []).filter((item) => !inPackages(item)),
  );
  const found = createMemo(() => matching(query(), installed()));
  const none = createMemo(() => !found().length);
  const { others, view } = createFocus(query, found, () => true);
  return () =>
    !none() ? (
      <view class="flex-col grow gap-3">
        {view(show)}
        <view class="flex-col">
          <InstalledTiles items={others} show={show} />
        </view>
      </view>
    ) : inventory() ? (
      <Empty
        icon="search"
        title={t("search-nothing", { query: query() })}
        action={<Button label={t("search-store")} onClick={searchStore} />}
      />
    ) : (
      <Loading label={t("sidebar-search-installed")} />
    );
}

function StoreSearch({ section, query, collection, show }: SearchPageProps) {
  const store = createResults(section, query);
  const found = createMemo(() => {
    const needle = query().toLowerCase();
    const remote = store.current()
      ? store.items()
      : store.items().filter(({ name, summary }) => (name + "\n" + summary).toLowerCase().includes(needle));
    return combined(matching(query(), collection.items), remote);
  });
  const { others, view } = createFocus(query, found, () => !store.waiting());
  const none = createMemo(() => !found().length);

  return (
    <Endless ready={store.hasMore} load={store.more}>
      <view class="flex-col grow gap-3">
        {view(show)}
        <Products items={others} show={show} />
        {() => {
          const reason = store.error();
          if (reason) return <Failure title={t("search-apps-unavailable")} reason={reason} retry={store.retry} />;
          if (!none()) return null;
          return store.waiting() ? (
            <Loading label={t("sidebar-search")} />
          ) : (
            <Empty icon="search" title={t("search-nothing", { query: query() })} />
          );
        }}
      </view>
    </Endless>
  );
}
