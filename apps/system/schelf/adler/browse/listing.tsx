import { createMemo } from "@lantharos/adler";
import { apps } from "@lantharos/adler/shell";
import { Empty, Failure, Loading, t } from "@lantharos/kontur";
import { categories, inCategory, installedItems, pageTitle, type Item, type Section } from "../catalog.ts";
import { inventory } from "../store/data.ts";
import { Endless } from "./more.tsx";
import { createResults } from "./results.ts";
import { Pictures, Products } from "./tiles.tsx";

const LEADS = 3;

interface ListingPageProps {
  section: Section;
  show: (item: Item) => void;
}

/** A category, or another page of the store. */
export function Listing({ section, show }: ListingPageProps) {
  const found = createResults(section);
  const { hasMore, error, waiting } = found;
  const installed = createMemo(() =>
    section in categories ? inCategory(section, installedItems(apps(), inventory() ?? [])) : [],
  );
  const items = createMemo(() => {
    const offered = found.items();
    if (hasMore() || !found.current()) return offered;
    const listed = new Set(offered.map((item) => item.id));
    return [...offered, ...installed().filter((item) => !listed.has(item.id))];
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
        if (reason) return <Failure title={t("browse-failed")} reason={reason} onRetry={found.retry} />;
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
