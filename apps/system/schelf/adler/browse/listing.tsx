import { apps, createMemo } from "@lantharos/adler";
import { Empty, Failure, Loading, t } from "@luft/kontur";
import {
  categories,
  combined,
  installedItems,
  pageTitle,
  results,
  type Collection,
  type Item,
  type Section,
} from "../catalog.ts";
import { inventory } from "../store/data.ts";
import { Endless } from "./more.tsx";
import { createResults } from "./results.ts";
import { Pictures, Products } from "./tiles.tsx";

const LEADS = 3;
const favourites: Partial<Record<Section, string>> = {
  office: "flatbed",
  graphics: "easel",
  audiovideo: "magpie",
  development: "draft",
  education: "heft",
  network: "mailman",
  utility: "convertible",
  system: "meet",
  extensions: "Seasons",
};

interface ListingPageProps {
  section: Section;
  collection: Collection;
  show: (item: Item) => void;
}

/** A category, or another page of the store. */
export function Listing({ section, collection, show }: ListingPageProps) {
  const found = createResults(section);
  const { hasMore, error, waiting } = found;
  const installed = createMemo(() =>
    section in categories ? installedItems(apps(), collection.items, inventory() ?? []) : [],
  );
  const items = createMemo(() => {
    const here = results(section, installed());
    const known = new Map(here.map((item) => [item.id, item]));
    const offered = combined(results(section, collection.items), found.items()).map(
      (item) => known.get(item.id) ?? item,
    );
    const favourite = offered.findIndex(({ id }) => id === `com.lantharos.${favourites[section]}`);
    if (favourite > 0) offered.unshift(...offered.splice(favourite, 1));
    if (hasMore() || !found.current()) return offered;
    const listed = new Set(offered.map((item) => item.id));
    return [...offered, ...here.filter((item) => !listed.has(item.id))];
  });
  const none = createMemo(() => !items().length);
  const ranked = section === "popular";
  const leads = createMemo(() => items().slice(0, LEADS));
  const rest = createMemo(() => items().slice(LEADS));
  return (
    <Endless ready={hasMore} load={found.more}>
      {section === "extensions" ? (
        <Pictures items={items} show={show} />
      ) : (
        <view class="flex-col gap-3">
          <Products items={leads} show={show} from={ranked ? 1 : undefined} large />
          <Products items={rest} show={show} from={ranked ? LEADS + 1 : undefined} />
        </view>
      )}
      {() => {
        const reason = error();
        if (reason) return <Failure title={t("browse-failed")} reason={reason} retry={found.retry} />;
        if (none() && !waiting())
          return (
            <Empty
              icon={section === "extensions" ? "puzzle" : (categories[section as keyof typeof categories] ?? "compass")}
              title={t(section === "extensions" ? "store-no-extensions" : "store-empty")}
            />
          );
        return none() && <Loading label={pageTitle({ section }) ?? ""} />;
      }}
    </Endless>
  );
}
