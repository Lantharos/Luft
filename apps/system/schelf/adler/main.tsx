import { app, apps, batch, createMemo, createSignal, feed, onKey, post, type Accessor } from "@lantharos/adler";
import { Icon, IconButton, NavItem, Scroll, Search, searchFocused, Shell, t } from "@luft/porcelain";
import {
  categories,
  installedItems,
  pageTitle,
  primary,
  results,
  type Collection,
  type Item,
  type Page,
  type Section,
} from "./catalog.ts";
import { Spotlight } from "./features.tsx";
import { Details, Products } from "./products.tsx";

function Shelf({ title, items, more, show }: { title: string; items: Item[]; more: () => void; show: (item: Item) => void }) {
  if (!items.length) return null;
  return (
    <view class="flex-col mt-[30px] gap-2">
      <view class="flex-row items-center justify-between pl-1">
        <view class="text-xl text-text font-semibold" accessibility={{ role: "heading" }}>
          {title}
        </view>
        <view
          class="flex-row items-center gap-1 px-2 h-8 rounded-lg hover:bg-hover"
          accessibility={{ role: "button", label: t("shelf-see-all") }}
          onClick={more}
        >
          <view class="text-sm text-muted font-medium">{t("shelf-see-all")}</view>
          <Icon name="go-next" size={14} />
        </view>
      </view>
      <Products items={items} show={show} />
    </view>
  );
}

function Discover({
  data,
  show,
  go,
  selected,
  select,
}: {
  data: Collection;
  show: (item: Item) => void;
  go: (section: Section) => void;
  selected: Accessor<number>;
  select: (n: number) => void;
}) {
  const picks = (...names: string[]) =>
    names.flatMap((name) => data.items.filter((item) => item.id === `com.lantharos.${name}`));
  return (
    <view class="flex-col">
      <Spotlight data={data} show={show} selected={selected} select={select} />
      <Shelf title={t("discover-picks")} items={picks("draft", "mailman", "heft")} show={show} more={() => go("apps")} />
      <Shelf
        title={t("discover-desktop")}
        items={picks("Seasons", "Focus", "NowPlaying")}
        show={show}
        more={() => go("extensions")}
      />
    </view>
  );
}

export function Main() {
  const data = feed<Collection | null>("schelf.collection");
  const [selected, select] = createSignal(0);
  const [page, setPage] = createSignal<Page>({ section: "discover" });
  const [previous, setPrevious] = createSignal<Page[]>([]);
  const [next, setNext] = createSignal<Page[]>([]);
  const usesLibrary = createMemo(() => {
    const { section, query, product } = page();
    return Boolean(query) || (!product && !["discover", "extensions", "apps"].includes(section));
  });
  const library = createMemo(() => (usesLibrary() ? apps() : []));
  const installed = createMemo(() => installedItems(library(), data()?.items ?? []));
  const visit = (destination: Page) =>
    batch(() => {
      setPrevious([...previous(), page()]);
      setPage(destination);
      setNext([]);
    });
  const go = (section: Section) => {
    const active = page();
    if (active.product || active.query || active.section !== section) visit({ section });
  };
  const show = (product: Item) => visit({ section: page().section, product });
  const back = () =>
    batch(() => {
      if (!previous().length) return;
      setNext([...next(), page()]);
      setPage(previous().at(-1)!);
      setPrevious(previous().slice(0, -1));
    });
  const forward = () =>
    batch(() => {
      if (!next().length) return;
      setPrevious([...previous(), page()]);
      setPage(next().at(-1)!);
      setNext(next().slice(0, -1));
    });
  const search = (query: string) => {
    const active = page();
    if (!query) {
      if (active.query) back();
    } else if (active.query) {
      setPage({ ...active, query });
      setNext([]);
    } else visit({ section: active.section, query });
  };
  onKey((key) => {
    if (key.alt && key.key === "Left") back();
    if (key.alt && key.key === "Right") forward();
    if (key.key === "Escape" && !searchFocused() && page().query) back();
  });

  const links = (map: typeof primary | typeof categories, quiet: boolean) =>
    Object.entries(map).map(([id, icon]) => (
      <NavItem
        icon={icon}
        quiet={quiet}
        label={t(quiet ? `category-${id}` : `sidebar-${id}`)}
        selected={() => page().section === id && !page().query}
        onClick={() => go(id as Section)}
      />
    ));
  const sidebar = (
    <>
      <Search value={() => page().query ?? ""} onChange={search} placeholder={t("sidebar-search")} />
      <Scroll>
        <view class="flex-col gap-0.5 pb-3">
          {links(primary, false)}
          <view class="h-5" />
          {links(categories, true)}
        </view>
      </Scroll>
    </>
  );
  const arrows = (
    <view class="flex-row items-center">
      <IconButton icon="go-previous" label={t("title-back")} onClick={back} disabled={() => !previous().length} />
      <IconButton icon="go-next" label={t("title-forward")} onClick={forward} disabled={() => !next().length} />
    </view>
  );
  const content = () => {
    const collection = data();
    const current = page();
    if (current.product) return <Details item={current.product} installed={app(current.product.id).launchable} go={go} />;
    if (current.section === "discover" && !current.query) {
      if (collection === undefined) return null;
      if (collection === null)
        return (
          <view class="flex-col h-[260px] items-center justify-center gap-4">
            <view class="text-muted text-base">{t("discover-failed")}</view>
            <view
              accessibility={{ role: "button", label: t("discover-try-again") }}
              class="px-5 py-2 rounded-full bg-selected hover:bg-hover text-text text-sm"
              onClick={() => post("schelf.reload", null)}
            >
              {t("discover-try-again")}
            </view>
          </view>
        );
      return <Discover data={collection} show={show} go={go} selected={selected} select={select} />;
    }
    const items = results(current, collection?.items ?? [], installed());
    if (items.length) return <Products items={items} show={show} />;
    return (
      <view class="flex-col h-[310px] items-center justify-center gap-4">
        <Icon name="system-search" size={38} />
        <view class="text-base text-muted">
          {current.query ? t("search-nothing", { query: current.query }) : t("installed-empty")}
        </view>
      </view>
    );
  };
  return (
    <Shell leading={arrows} sidebar={sidebar} title={() => pageTitle(page())}>
      {() => (
        <Scroll>
          <view class="flex-col px-[26px] pb-7">{content()}</view>
        </Scroll>
      )}
    </Shell>
  );
}
