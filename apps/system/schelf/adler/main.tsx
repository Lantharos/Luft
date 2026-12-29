import { ActivityButton, ActivityDialog, FailureDialog } from "./management/activity.tsx";
import { OptionsDialog } from "./permissions/panel.tsx";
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
  requestClose,
  type Accessor,
} from "@lantharos/adler";
import {
  Button,
  Spinner,
  HistoryButtons,
  PageBody,
  PageTitle,
  dialogOpen,
  Icon,
  IconButton,
  SidebarItem,
  Scroll,
  Sidebar,
  textFocused,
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
import { Details, ProductDialog } from "./products.tsx";
import { Packages, Products } from "./browse/tiles.tsx";
import { CollectionResults, EmptyResults } from "./browse/collection.tsx";

import { FileDetails, installer, Parcel } from "./management/files.tsx";
import { extensionStatus } from "./management/extensions.tsx";
import { PreferenceDialog } from "./management/preferences.tsx";
import { KindDialog, filterLibrary, librarySection } from "./management/library.tsx";
import { Sources, SourceDialog } from "./management/sources.tsx";
import { Dashboard, type DashboardPage } from "./developer/dashboard.tsx";
import { observeAccount } from "./developer/resources.ts";
import { CheckDialog } from "./developer/checks.tsx";
import { ChangeDialog, reload } from "./developer/change.tsx";
import { Account, AccessNotice, observeProfile } from "./store/account.tsx";
import { route } from "./store/routing.ts";
import { checkOnce, listen, Review, Updates } from "./store/actions.tsx";
import { ChannelDialog } from "./store/channel.tsx";
import { loadImages, inventory, matches, discovery, packages, details, watchStore } from "./store/data.ts";

function Shelf({
  title,
  items,
  more,
  show,
}: {
  title: string;
  items: Item[];
  more: () => void;
  show: (item: Item) => void;
}) {
  if (!items.length) return null;
  return (
    <view class="flex-col mt-5 gap-2.5">
      <view class="flex-row items-center justify-between pl-1">
        <view class="text-[17px] text-text font-semibold" accessibility={{ role: "heading" }}>
          {title}
        </view>
        <view
          class="flex-row items-center gap-1 px-2 h-8 rounded-lg hover:bg-hover"
          accessibility={{ role: "button", label: t("shelf-see-all") }}
          onClick={more}
        >
          <view class="text-sm text-muted font-medium">{t("shelf-see-all")}</view>
          <Icon name="chevron-right" size={14} />
        </view>
      </view>
      <Products items={items} show={show} compact={items.length === 3} />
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
  const selectedApps = picks("draft", "mailman", "heft");
  const desktop = picks("Seasons", "Focus", "NowPlaying");
  const shelves = createMemo(() => {
    const data = discovery()?.data;
    if (!data) return;
    const used = new Set([...selectedApps, ...desktop].map((item) => item.id));
    const take = (items: Item[]) => {
      const chosen = items.filter((item) => !used.has(item.id)).slice(0, 4);
      for (const app of chosen) used.add(app.id);
      return combined([], chosen);
    };
    return { popular: take(data.popular), updated: take(data.updated) };
  });
  return (
    <view class="flex-col">
      <Spotlight data={data} show={show} selected={selected} select={select} />
      <Shelf title={t("discover-picks")} items={selectedApps} show={show} more={() => go("apps")} />
      {() =>
        shelves() && (
          <Shelf title={t("title-popular")} items={shelves()!.popular} show={show} more={() => go("popular")} />
        )
      }
      <Shelf title={t("discover-desktop")} items={desktop} show={show} more={() => go("extensions")} />
      {() =>
        shelves() && (
          <Shelf title={t("title-updated")} items={shelves()!.updated} show={show} more={() => go("updated")} />
        )
      }
    </view>
  );
}

export function Main() {
  return (
    <view class="w-full h-full">
      {() => {
        const file = installer();
        return file === undefined ? null : <Store parcel={!!file} />;
      }}
    </view>
  );
}

function Store({ parcel }: { parcel: boolean }) {
  const data = feed<Collection | null>("schelf.collection");
  const [selected, select] = createSignal(0);
  const stack = feed<Page[]>("window.restored")() ?? [];
  const [page, setPage] = createSignal<Page>(stack.at(-1) ?? { section: parcel ? "files" : "discover" });
  const installing = createMemo(() => page().section === "files" && !page().product && !page().query);
  const [previous, setPrevious] = createSignal<Page[]>(stack.slice(0, -1));
  const [next, setNext] = createSignal<Page[]>([]);
  if (!parcel)
    createEffect(() => {
      const pages = [...previous(), page()].filter((item) => !item.dashboard && item.section !== "files");
      post("window.keep", pages.slice(-32));
    });
  observeAccount(() =>
    batch(() => {
      setPrevious((list) => list.filter((item) => !item.dashboard));
      setNext((list) => list.filter((item) => !item.dashboard));
      if (page().dashboard) setPage({ section: "account" });
    }),
  );
  loadImages();
  observeProfile();
  listen();
  const usesLibrary = createMemo(() => {
    const { section, query, product } = page();
    return !product && (Boolean(query) || section === "installed" || section in categories);
  });
  const library = createMemo(() => (usesLibrary() ? apps() : []));
  let requested = false;
  const [limit, setLimit] = createSignal(36);
  const loadLibrary = () => {
    if (!requested) {
      requested = true;
      post("schelf.inventory", null);
    }
  };
  let loaded = false;
  const request = (current: Page, refresh = false) => {
    const { section, query, product } = current;
    if (refresh && (product || section === "sources" || section === "files")) return;
    if (usesLibrary() || product || section === "files") loadLibrary();
    if (!product && !query && section === "updates") checkOnce();
    if (!product && !query && section === "discover" && !loaded) {
      loaded = true;
      post("schelf.discover", null);
    }

    if (!product && !query && section === "sources") post("schelf.sources", null);
    if (product) {
      if (product.kind !== "installed") post("schelf.product", product.id);
    } else if (
      query ||
      section in categories ||
      section === "apps" ||
      section === "popular" ||
      section === "updated" ||
      section === "extensions"
    ) {
      const browse = () =>
        post("schelf.browse", { section, query: query?.trim() ?? "", limit: refresh ? limit() : undefined });
      if (query && !refresh) onCleanup(after(230, browse));
      else browse();
    }
  };
  createEffect(() => {
    setLimit(36);
    request(page());
  });
  if (!parcel)
    watchStore(() => {
      loaded = false;
      request(page(), true);
    });
  const [pastHeading, setPastHeading] = createSignal(false);
  const productOffset = (offset: number) => setPastHeading(offset >= 60);
  const activeProduct = createMemo(() => {
    const item = page().product;
    if (!item || item.kind === "installed") return item;
    const response = details();
    const data = response?.id === item.id ? response.data : undefined;
    const listing = data?.listing ?? data;
    if (!listing?.name) return item;
    return {
      ...item,
      name: listing.name,
      icon: item.icon || listing.icon || "",
      summary: item.summary || listing.summary || "",
      kind: listing.kind ?? item.kind,
      origin: data?.listing?.origin ?? item.origin,
      package: data?.listing?.package ?? item.package,
    };
  });
  const watchingExtensions = createMemo(() => {
    const { section, query, product } = page();
    if (product) return activeProduct()?.kind === "extension";
    return section === "installed" && !query && librarySection() === "extensions";
  });
  createEffect(() => {
    if (watchingExtensions()) {
      post("schelf.extensions", true);
      onCleanup(() => post("schelf.extensions", false));
    }
  });
  const installed = createMemo(() =>
    usesLibrary() ? installedItems(library(), data()?.items ?? [], inventory() ?? []) : [],
  );
  let transition: "back" | "forward" | "section" | undefined;
  const visit = (destination: Page) =>
    batch(() => {
      setPrevious([...previous(), page()]);
      transition = destination.product || destination.dashboard ? "forward" : "section";
      setPage(destination);
      setNext([]);
    });
  if (!parcel) route(visit, loadLibrary, data);
  const go = (section: Section) => {
    const active = page();
    if (active.dashboard || active.product || active.query || active.section !== section) visit({ section });
  };
  const show = (product: Item) => visit({ section: page().section, product });
  const back = () =>
    batch(() => {
      if (!previous().length) return;
      setNext([...next(), page()]);
      transition = "back";
      setPage(previous().at(-1)!);
      setPrevious(previous().slice(0, -1));
    });
  const forward = () =>
    batch(() => {
      if (!next().length) return;
      setPrevious([...previous(), page()]);
      transition = "forward";
      setPage(next().at(-1)!);
      setNext(next().slice(0, -1));
    });
  const search = (query: string) => {
    const active = page();
    if (!query) {
      if (active.query) back();
    } else if (active.query) {
      transition = undefined;
      setPage({ ...active, query });
      setNext([]);
    } else visit({ section: active.section, query });
  };
  onKey((key) => {
    if (dialogOpen()) return;
    if (key.alt && key.key === "Left") back();
    if (key.alt && key.key === "Right") forward();
    if (key.key === "Escape" && !textFocused()) installing() ? requestClose() : back();
  });

  const links = (map: typeof primary | typeof categories) =>
    Object.entries(map).map(([id, icon], index) => (
      <SidebarItem
        icon={icon}
        groupStart={map === categories && index === 0}
        label={t(map === categories ? `category-${id}` : `sidebar-${id}`)}
        selected={() => page().section === id && !page().query}
        onClick={() => go(id as Section)}
      />
    ));
  const sidebar = parcel ? undefined : (
    <Sidebar
      value={() => page().query ?? ""}
      onChange={search}
      placeholder={t("sidebar-search")}
      footer={
        <SidebarItem
          icon="user-info"
          label={t("sidebar-account")}
          selected={() => page().section === "account" && !page().query}
          onClick={() => go("account")}
        />
      }
    >
      {links(primary)}
      {links(categories)}
    </Sidebar>
  );
  const arrows = () => (
    <HistoryButtons
      back={back}
      forward={forward}
      canBack={() => !!previous().length}
      canForward={() => !!next().length}
      backLabel={t("ui-dialog-back")}
      forwardLabel={t("title-forward")}
    />
  );
  const content = (current: Page) => {
    const item = current.product;
    if (item) return () => Details({ item: activeProduct() ?? item, go, show });
    if (!current.query && current.section === "sources") return Sources;
    if (!current.query && current.section === "account") {
      const developer = (dashboard: DashboardPage) => visit({ section: "account", dashboard });
      return current.dashboard ? (
        <Dashboard page={current.dashboard} visit={developer} />
      ) : (
        <Account show={show} developer={() => developer({ title: t("app-developer"), view: "publishers" })} />
      );
    }
    if (!current.query && current.section === "updates") return () => Updates({ go });
    const collection = data();
    if (current.section === "discover" && !current.query) {
      if (collection === undefined)
        return (
          <view class="h-[260px] items-center justify-center">
            <Spinner />
          </view>
        );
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
    const query = current.query?.trim();
    const wantsPackages = query && [...query].length >= 2;
    const system = wantsPackages && packages()?.query === query ? packages() : undefined;
    const names = new Set(items.map((item) => item.package).filter(Boolean));
    const packageItems: Item[] =
      system?.data
        ?.filter((entry) => !names.has(entry.package))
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
    const extensions = filters?.section === "extensions";
    const error = extensions && extensionStatus();
    const loading = libraryOnly ? !inventory() || error === undefined : !reply;
    return (
      <view class="flex-col gap-4">
        {filters?.header}
        {error && <view class="text-sm text-muted">{error}</view>}
        {items.length ? (
          <>
            {() => (
              <CollectionResults
                items={items.slice(0, limit())}
                show={show}
                page={current}
                library={filters?.section}
              />
            )}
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
          !items.length &&
          !error &&
          !packageItems.length &&
          (!wantsPackages || !!system) && <EmptyResults page={current} library={filters?.section} />
        )}
        {wantsPackages && (!system || !!system.error || !!packageItems.length) && (
          <view class="flex-col mt-3 gap-2">
            <view class="text-xl font-semibold">{t("search-packages")}</view>
            {!system ? (
              <Spinner />
            ) : system.error ? (
              <view class="text-sm text-muted">{t("search-packages-failed", { error: system.error })}</view>
            ) : (
              <Packages items={packageItems} show={show} />
            )}
          </view>
        )}
      </view>
    );
  };
  const overlay = () => (
    <>
      {FileDetails}
      <CheckDialog />
      <ProductDialog />
      {ChangeDialog}
      {ActivityDialog}
      {() => AccessNotice({ open: () => go("account") })}
      {() => FailureDialog({ show })}
      {OptionsDialog}
      {() => Review(parcel)}
      {ChannelDialog}
      {SourceDialog}
      {KindDialog}
      {PreferenceDialog}
    </>
  );
  return (
    <>
      {() =>
        installing() ? (
          <Shell overlay={overlay}>
            <Parcel show={show} />
          </Shell>
        ) : (
          <Shell
            overlay={overlay}
            actions={() => {
              const current = page();
              if (current.dashboard)
                return (
                  <>
                    {ActivityButton}
                    <IconButton
                      icon="view-refresh"
                      label={t("store-refresh-developer")}
                      onClick={() => reload((value) => value + 1)}
                    />
                  </>
                );
              if (current.query || current.product || current.section !== "installed") return ActivityButton();
              return (
                <>
                  {ActivityButton}
                  <IconButton icon="layers" label={t("title-sources")} onClick={() => go("sources")} />
                  <IconButton
                    icon="view-refresh"
                    label={t("store-refresh")}
                    onClick={() => post("schelf.inventory", null)}
                  />
                </>
              );
            }}
            leading={arrows}
            sidebar={sidebar}
            title={<PageTitle text={() => (pastHeading() ? activeProduct()?.name : null) ?? pageTitle(page())} />}
          >
            {() => {
              const current = page();
              return (
                <Scroll transition={transition} onOffset={current.product ? productOffset : undefined}>
                  <PageBody>{() => content(current)}</PageBody>
                </Scroll>
              );
            }}
          </Shell>
        )
      }
    </>
  );
}
