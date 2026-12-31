import { apps, createMemo, createSignal, type Accessor } from "@lantharos/adler";
import { Button, Empty, Failure, Loading, Section, Spinner, t } from "@luft/kontur";
import { installedItems, searchResults, type Collection, type Item, type Section as Place } from "../catalog.ts";
import { installedRecord } from "../management/launcher.ts";
import { inventory, packages, sourceName } from "../store/data.ts";
import { Endless } from "./more.tsx";
import { createResults } from "./results.ts";
import { Heading, Installed, Products, saying, washed } from "./tiles.tsx";

/** How many apps on this computer show before asking for all of them. */
const FEW = 6;

function subtitle(item: Item) {
  const record = installedRecord(item);
  return record ? sourceName(record) : saying(item);
}

function Match({ item, show }: { item: Item; show: (item: Item) => void }) {
  return (
    <view
      class="flex-col p-5 rounded-group"
      style={washed(item)}
      accessibility={{ role: "button", label: item.name }}
      onClick={() => show(item)}
    >
      <Heading item={item} size={72}>
        <Installed item={item} />
      </Heading>
    </view>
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
  const [all, showAll] = createSignal(false);
  const here = createMemo(() => (all() ? found().computer : found().computer.slice(0, FEW)));
  const match = createMemo(() => found().items.find((item) => item.name.toLowerCase() === query().toLowerCase())?.id);
  const offered = (kind: "app" | "extension") =>
    createMemo(() =>
      found().items.filter((item) => (item.kind === "extension") === (kind === "extension") && item.id !== match()),
    );
  const listed = offered("app");
  const extensions = offered("extension");
  const system = createMemo((): Item[] => {
    const reply = packages();
    if (reply?.query !== query()) return [];
    return (reply.data ?? [])
      .filter((entry) => !found().packages.has(entry.package))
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
      }));
  });
  const lookingForPackages = () => [...query()].length > 1 && packages()?.query !== query();
  const any = (items: Accessor<Item[]>) => createMemo(() => items().length > 0);
  const [onComputer, inStore, extending, packaged] = [any(here), any(listed), any(extensions), any(system)];
  const nothing = createMemo(
    () => !onComputer() && !match() && !inStore() && !extending() && !packaged() && !lookingForPackages(),
  );
  const more = createMemo(() => !all() && found().computer.length > FEW);

  return (
    <Endless ready={store.hasMore} load={store.more}>
      <view class="flex-col gap-6">
        {() => {
          const id = match();
          const item = id && found().items.find((entry) => entry.id === id);
          return item && <Match item={item} show={show} />;
        }}
        {() =>
          onComputer() && (
            <Section title={t("search-on-computer")}>
              <Products items={here} show={show} caption={subtitle} />
              {() =>
                more() && (
                  <view class="justify-center">
                    <Button label={t("store-more")} onClick={() => showAll(true)} />
                  </view>
                )
              }
            </Section>
          )
        }
        {() =>
          extending() && (
            <Section title={t("search-extensions")}>
              <Products items={extensions} show={show} />
            </Section>
          )
        }
        {() =>
          inStore() && (
            <Section title={t("search-apps")}>
              <Products items={listed} show={show} />
            </Section>
          )
        }
        {() => {
          const reason = store.error();
          return reason && <Failure title={t("search-apps-unavailable")} reason={reason} retry={store.retry} />;
        }}
        {() =>
          (packaged() || lookingForPackages()) && (
            <Section title={t("search-packages")}>
              {() =>
                packaged() ? (
                  <Products items={system} show={show} />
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
