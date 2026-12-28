import { createSignal, scheme, textScale } from "@lantharos/adler";
import { colors, Icon, t } from "@luft/porcelain";
import { categories, type Item, type Page, type Section } from "../catalog.ts";
import type { LibrarySection } from "../management/library.tsx";
import { AppIcons, Artwork, Packages, Products, type ListingProps } from "./tiles.tsx";

const showcases: Partial<Record<Section, string>> = {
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

function Showcase({ item, show }: { item: Item; show: ListingProps["show"] }) {
  const shots = item.screenshots!;
  const screenshot = () => shots.find((shot) => shot.endsWith(`/${scheme()}.webp`)) ?? shots[0]!;
  return (
    <view
      class="items-center rounded-2xl gap-5 px-3 py-3 hover:bg-hover active:bg-selected"
      accessibility={{ role: "button", label: item.name }}
      onClick={() => show(item)}
    >
      <view class="flex-col items-start w-0 grow gap-2">
        <Artwork item={item} size={58} />
        <view class="text-text text-[23px] font-semibold">{item.name}</view>
        {item.summary && item.summary !== item.name && <view class="text-muted text-[15px]">{item.summary}</view>}
        <view class="items-center gap-1 mt-2">
          <view class="text-sm text-text font-semibold">{t("app-details")}</view>
          <Icon name="go-next" size={14} />
        </view>
      </view>
      <image class="w-5/9 h-[216px] rounded-xl" src={screenshot} fit="contain" />
    </view>
  );
}

function Match({ item, show }: { item: Item; show: ListingProps["show"] }) {
  return (
    <view
      class="items-center gap-4 py-4 px-3 rounded-xl hover:bg-hover active:bg-selected"
      accessibility={{ role: "button", label: item.name }}
      onClick={() => show(item)}
    >
      <Artwork item={item} size={72} />
      <view class="flex-col grow w-0 gap-1">
        <view class="text-[21px] text-text font-semibold">{item.name}</view>
        {item.summary && item.summary !== item.name && <view class="text-[15px] text-muted">{item.summary}</view>}
      </view>
      <Icon name="go-next" size={17} color={colors.muted} />
    </view>
  );
}

interface Location {
  page: Page;
  library?: LibrarySection;
}

function emptyMessage({ page, library }: Location) {
  if (page.query) return { symbol: "system-search", title: t("search-nothing", { query: page.query }) };
  if (library === "packages")
    return { symbol: "package-open", title: t("store-no-packages"), note: t("installed-empty-packages") };
  if (library === "extensions" || page.section === "extensions")
    return { symbol: "application-x-addon", title: t("store-no-extensions") };
  if (library) return { symbol: "drive-harddisk", title: t("installed-empty") };
  const symbol = page.section in categories ? categories[page.section as keyof typeof categories] : "compass";
  return { symbol, title: t("store-empty") };
}

export function EmptyResults(location: Location) {
  const { symbol, title, note } = emptyMessage(location);
  return (
    <view class="flex-col min-h-[320px] items-center justify-center gap-4">
      <Icon name={symbol} size={48} color={colors.muted} />
      <view class="flex-col gap-2 max-w-[360px]">
        <view class="text-text text-lg font-semibold text-center">{title}</view>
        {note && <view class="text-muted text-sm text-center">{note}</view>}
      </view>
    </view>
  );
}

export function CollectionResults({ items, show, page, library }: ListingProps & Location) {
  if (library === "apps") return <AppIcons items={items} show={show} />;
  if (library === "packages") return <Packages items={items} show={show} />;
  const query = page.query?.trim().toLowerCase();
  const section = page.section;
  const category = !query && !library && (section in categories || section === "extensions");
  const name = category ? showcases[section] : undefined;
  const featured = query
    ? items.find((item) => item.name.toLowerCase() === query)
    : name && items.find((item) => item.id === `com.lantharos.${name}` && item.screenshots?.length);
  if (!category && !featured) return <Products items={items} show={show} ranked={!query && section === "popular"} />;
  const [wide, setWide] = createSignal(true);
  return (
    <view class="flex-col" onLayout={(width) => setWide(width >= 552 * textScale())}>
      {() => {
        const highlight = !featured && items.length >= 4 && wide();
        const remaining = featured ? items.filter((item) => item !== featured) : highlight ? items.slice(4) : items;
        return (
          <>
            {featured ? (
              category && wide() ? (
                <Showcase item={featured} show={show} />
              ) : (
                <Match item={featured} show={show} />
              )
            ) : highlight ? (
              <AppIcons items={items.slice(0, 4)} show={show} featured />
            ) : null}
            {!!remaining.length && (featured || highlight) && <view class="h-px bg-line mx-2 my-4" />}
            {!!remaining.length && <Products items={remaining} show={show} />}
          </>
        );
      }}
    </view>
  );
}
