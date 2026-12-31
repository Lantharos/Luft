import { apps, createMemo, type Accessor } from "@lantharos/adler";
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
import { createResults } from "./results.ts";
import { Artwork, Products, saying, washed } from "./tiles.tsx";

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

function InstalledSearch({ query, collection, show, searchStore }: SearchPageProps) {
  const installed = createMemo(() =>
    installedItems(apps(), collection.items, inventory() ?? []).filter((item) => !inPackages(item)),
  );
  const found = createMemo(() => matching(query(), installed()));
  const none = createMemo(() => !found().length);
  return () =>
    !none() ? (
      <InstalledTiles items={found} show={show} />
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
  const match = createMemo(() => likeliest(query(), found()) || undefined);
  const others = createMemo(() => found().filter((item) => item !== match()));
  const none = createMemo(() => !found().length);

  return (
    <Endless ready={store.hasMore} load={store.more}>
      <view class="flex-col gap-3">
        {() => {
          const item = match();
          return item && <Match item={item} show={show} />;
        }}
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
