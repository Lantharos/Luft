import {
  after,
  createEffect,
  onCleanup,
  apps,
  batch,
  createMemo,
  createSignal,
  feed,
  onKey,
  post,
  type Accessor,
} from "@lantharos/adler";
import {
  Button,
  Spinner,
  ToolbarGroup,
  dialogOpen,
  Icon,
  IconButton,
  NavItem,
  Scroll,
  Search,
  searchFocused,
  Shell,
  t,
} from "@luft/porcelain";
import {
  categories,
  combined,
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

import { files, Parcels } from "./management/files.tsx";
import { PreferenceDialog } from "./management/preferences.tsx";
import { KindDialog, filterLibrary } from "./management/library.tsx";
import { Sources, SourceDialog } from "./management/sources.tsx";
import { Account } from "./store/account.tsx";
import { listen, Review, Updates } from "./store/actions.tsx";
import { ChannelDialog } from "./store/channel.tsx";
import { loadImages, inventory, matches } from "./store/data.ts";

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
  createEffect(() => {
    if (files()?.length) setPage({ section: "files" });
  });
  loadImages();
  listen();
  const usesLibrary = createMemo(() => {
    const { section, query, product } = page();
    return !product && (Boolean(query) || section === "installed" || section in categories);
  });
  const library = createMemo(() => (usesLibrary() ? apps() : []));
  let requested = false;
  const [limit, setLimit] = createSignal(36);
  const request = (current: Page) => {
    const { section, query, product } = current;
    if (!requested && (usesLibrary() || product || section === "files")) {
      requested = true;
      post("schelf.inventory", null);
    }
    if (product?.kind === "extension") {
      post("schelf.extensions", true);
      onCleanup(() => post("schelf.extensions", false));
    }
    if (!product && !query && section === "sources") post("schelf.sources", null);
    if (product) {
      if (product.kind !== "installed") post("schelf.product", product.id);
    } else if (query || section in categories || section === "apps" || section === "extensions") {
      const browse = () => post("schelf.browse", { section, query: query?.trim() ?? "" });
      if (query) onCleanup(after(230, browse));
      else browse();
    }
  };
  createEffect(() => {
    setLimit(36);
    request(page());
  });
  const installed = createMemo(() => (usesLibrary() ? installedItems(library(), data()?.items ?? [], inventory() ?? []) : []));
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
    if (dialogOpen()) return;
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
          {() =>
            !!files()?.length && (
              <NavItem
                icon="box"
                label={t("install-window-title")}
                selected={() => page().section === "files" && !page().query}
                onClick={() => go("files")}
              />
            )
          }
          {links(primary, false)}
          <view class="h-5" />
          {links(categories, true)}
        </view>
      </Scroll>
      <NavItem
        icon="user-info"
        label={t("sidebar-account")}
        selected={() => page().section === "account" && !page().query}
        onClick={() => go("account")}
      />
    </>
  );
  const arrows = (
    <ToolbarGroup>
      <IconButton icon="go-previous" label={t("title-back")} onClick={back} disabled={() => !previous().length} />
      <IconButton icon="go-next" label={t("title-forward")} onClick={forward} disabled={() => !next().length} />
    </ToolbarGroup>
  );
  const content = (current: Page) => {
    const item = current.product;
    if (item) return () => Details({ item, go });
    if (!current.query && current.section === "files") return <Parcels show={show} />;
    if (!current.query && current.section === "sources") return Sources;
    if (!current.query && current.section === "account") return <Account show={show} />;
    if (!current.query && current.section === "updates") return Updates;
    const collection = data();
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
    const local = results(current, collection?.items ?? [], installed());
    const libraryOnly = current.section === "installed" && !current.query;
    const response = libraryOnly ? undefined : matches();
    const reply =
      response?.section === current.section && response.query === (current.query?.trim() ?? "") ? response : undefined;
    const filters = libraryOnly ? filterLibrary(local) : null;
    const items = filters?.visible ?? combined(local, reply?.data ?? []);
    const more = () => {
      const shown = limit() + 36;
      setLimit(shown);
      if (reply?.more && shown > items.length)
        post("schelf.browse", { section: current.section, query: current.query?.trim() ?? "", limit: shown });
    };
    const loading = libraryOnly ? !inventory() : !reply;
    return (
      <view class="flex-col gap-4">
        {filters?.header}
        {items.length ? (
          <>
            {() => <Products items={items.slice(0, limit())} show={show} />}
            {() =>
              (items.length > limit() || !!reply?.more) && (
                <view class="justify-center">
                  <Button label={t("store-more")} onClick={more} />
                </view>
              )
            }
          </>
        ) : null}
        {loading ? (
          <view class="items-center justify-center h-20">
            <Spinner />
          </view>
        ) : reply?.error ? (
          <view class="items-center justify-center gap-3">
            <view class="text-sm text-muted min-w-0">{reply.error}</view>
            <Button
              label={t("discover-try-again")}
              onClick={() => post("schelf.browse", { section: current.section, query: current.query?.trim() ?? "" })}
            />
          </view>
        ) : (
          !items.length && (
            <view class="flex-col h-[310px] items-center justify-center gap-4">
              <Icon name="system-search" size={38} />
              <view class="text-base text-muted">
                {current.query ? t("search-nothing", { query: current.query }) : t(filters?.empty ?? "store-empty")}
              </view>
            </view>
          )
        )}
      </view>
    );
  };
  return (
    <Shell
      overlay={
        <>
          {Review}
          {ChannelDialog}
          {SourceDialog}
          {KindDialog}
          {PreferenceDialog}
        </>
      }
      actions={() => {
        const current = page();
        if (current.query || current.product || current.section !== "installed") return null;
        return (
          <ToolbarGroup>
            <IconButton icon="layers" label={t("title-sources")} onClick={() => go("sources")} />
            <IconButton icon="view-refresh" label={t("store-refresh")} onClick={() => post("schelf.inventory", null)} />
          </ToolbarGroup>
        );
      }}
      leading={arrows}
      sidebar={sidebar}
      title={() => pageTitle(page())}
    >
      {() => {
        const current = page();
        return (
          <Scroll>
            <view class="flex-col px-[26px] pb-7">{() => content(current)}</view>
          </Scroll>
        );
      }}
    </Shell>
  );
}
