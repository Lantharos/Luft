import { SidebarProgress, OperationError, FailureDialog } from "./management/activity.tsx";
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
  ToolbarButton,
  SidebarItem,
  Scroll,
  Sidebar,
  sidebarOpen,
  textFocused,
  Shell,
  t,
} from "@luft/kontur";
import {
  categories,
  combined,
  installedItems,
  pageTitle,
  primary,
  results,
  searchResults,
  type Collection,
  type Item,
  type Page,
  type Section,
} from "./catalog.ts";
import { Spotlight } from "./features.tsx";
import { Details, ProductDialog } from "./products.tsx";
import { ComputerMatches, StoreMatches, packageMatches } from "./browse/search.tsx";
import { Products } from "./browse/tiles.tsx";
import { CollectionResults, EmptyResults } from "./browse/collection.tsx";

import { FileDetails, installer, Parcel } from "./management/files.tsx";
import { InstalledExtensions } from "./management/extensions.tsx";
import { extensionStatus, ExtensionDialog } from "./extensions/state.tsx";
import { ExtensionPage } from "./extensions/page.tsx";
import { PreferenceDialog } from "./management/preferences.tsx";
import { KindDialog, filterLibrary, librarySection } from "./management/library.tsx";
import { AddSource, Sources, SourceDialog } from "./management/sources.tsx";
import { Developer } from "./developer/mode.tsx";
import { developerSession } from "./developer/session.ts";
import { CheckDialog } from "./developer/checks.tsx";
import { ChangeDialog } from "./developer/change.tsx";
import { Account, AccessNotice, observeProfile, profile } from "./store/account.tsx";
import { route } from "./store/routing.ts";
import { checkOnce, listen, Review } from "./store/actions.tsx";
import { Updates } from "./store/updates.tsx";
import { ChannelDialog } from "./store/channel.tsx";
import { loadImages, inventory, matches, discovery, details, watchStore } from "./store/data.ts";

declare const schelfCollection: Collection;
const collection = schelfCollection;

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
        <view class="text-label text-text font-semibold" accessibility={{ role: "heading" }}>
          {title}
        </view>
        <view
          class="flex-row items-center gap-1 px-2 h-8 rounded-small hover:bg-hover"
          accessibility={{ role: "button", label: t("shelf-see-all") }}
          onClick={more}
        >
          <view class="text-body text-muted font-medium">{t("shelf-see-all")}</view>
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
  const [selected, select] = createSignal(0);
  const stack = feed<Page[]>("window.restored")() ?? [];
  const [page, setPage] = createSignal<Page>(stack.at(-1) ?? { section: parcel ? "files" : "discover" });
  const installing = createMemo(() => page().section === "files" && !page().product && !page().query);
  const [previous, setPrevious] = createSignal<Page[]>(stack.slice(0, -1));
  const [next, setNext] = createSignal<Page[]>([]);
  if (!parcel)
    createEffect(() => {
      const pages = [...previous(), page()].filter((item) => item.section !== "files");
      post("window.keep", pages.slice(-32));
    });
  const developer = developerSession();
  loadImages();
  observeProfile();
  listen();
  const usesLibrary = createMemo(() => {
    const { section, query, product } = page();
    return !page().extension && !product && (Boolean(query) || section === "installed" || section in categories);
  });
  const library = createMemo(() => (usesLibrary() ? apps() : []));
  let requested = false;
  const [limit, setLimit] = createSignal(36);
  const [localLimit, setLocalLimit] = createSignal(8);
  const loadLibrary = () => {
    if (!requested) {
      requested = true;
      post("schelf.inventory", null);
    }
  };
  let loaded = false;
  const request = (current: Page, refresh = false) => {
    const { section, query, product } = current;
    if (current.extension) return;
    if (refresh && (product || section === "sources" || section === "files")) return;
    if (usesLibrary() || product || section === "files") loadLibrary();
    if (!query && (section === "updates" || section === "installed")) checkOnce();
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
    setLocalLimit(8);
    request(page());
  });
  if (!parcel)
    watchStore(() => {
      loaded = false;
      request(page(), true);
    });
  const [extensionTitle, titleExtension] = createSignal("");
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
    if (page().extension) return true;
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
    usesLibrary() ? installedItems(library(), collection.items, inventory() ?? []) : [],
  );
  let transition: "back" | "forward" | "section" | undefined;
  const visit = (destination: Page) =>
    batch(() => {
      developer.leave();
      developer.close();
      setPrevious([...previous(), page()]);
      transition = destination.product || destination.extension ? "forward" : "section";
      setPage(destination);
      setNext([]);
    });
  if (!parcel) route(visit, loadLibrary, collection.items);
  const go = (section: Section) => {
    const active = page();
    if (active.product || active.extension || active.query || active.section !== section) visit({ section });
  };
  const configure = (extension: string) => visit({ section: "installed", extension });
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
    if (!query.trim()) {
      if (active.query) back();
    } else if (active.query) {
      transition = undefined;
      setPage({ ...active, query });
      setNext([]);
    } else visit({ section: active.section, query });
  };
  onKey((key) => {
    if (dialogOpen() || sidebarOpen() || developer.active()) return;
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
  const sidebar = () => (
    <Sidebar
      value={() => page().query ?? ""}
      onChange={search}
      placeholder={t("sidebar-search")}
      footer={
        <>
          <SidebarProgress />
          {() => {
            const user = profile()?.data?.account;
            return (
              <SidebarItem
                icon="user-round"
                label={user?.name || user?.email || t("sidebar-account")}
                trailing={() => developer.checking() && <Spinner />}
                onClick={developer.enter}
              />
            );
          }}
        </>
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
    if (current.extension)
      return (
        <ExtensionPage
          id={current.extension}
          subpage={current.subpage}
          title={titleExtension}
          enter={(subpage) => visit({ ...current, subpage })}
          back={back}
        />
      );
    if (item) return () => Details({ item: activeProduct() ?? item, go, show, configure });
    if (!current.query && current.section === "sources") return Sources;
    if (current.section === "discover" && !current.query) {
      return <Discover data={collection} show={show} go={go} selected={selected} select={select} />;
    }
    const query = current.query?.trim() ?? "";
    const libraryOnly = current.section === "installed" && !current.query;
    const response = libraryOnly ? undefined : matches();
    const reply = response?.section === current.section && response.query === query ? response : undefined;
    const remote = reply?.data ?? [];
    const found = query ? searchResults(query, collection.items, installed(), remote) : null;
    const filters = libraryOnly ? filterLibrary(installed()) : null;
    const items =
      filters?.visible ?? found?.items ?? combined(results(current.section, collection.items, installed()), remote);
    const packageSection = found && packageMatches(query, found.packages, show);
    const more = () => {
      const shown = limit() + 36;
      setLimit(shown);
      if (reply?.more && shown > items.length) post("schelf.browse", { section: current.section, query, limit: shown });
    };
    const extensions = filters?.section === "extensions";
    const error = extensions && extensionStatus();
    const loading = libraryOnly ? !inventory() || error === undefined : !reply || (!!found && !inventory());
    return (
      <view class="flex-col gap-4">
        {filters?.header}
        {!!found?.computer.length && (
          <ComputerMatches
            items={found.computer}
            show={show}
            limit={localLimit}
            more={() => setLocalLimit((n) => n + 24)}
          />
        )}
        {error && <view class="text-body text-muted">{error}</view>}
        {items.length || reply?.more ? (
          <>
            {() =>
              found ? (
                <StoreMatches items={items.slice(0, limit())} show={show} page={current} />
              ) : filters?.section === "extensions" ? (
                <InstalledExtensions items={items.slice(0, limit())} show={show} configure={configure} />
              ) : (
                <CollectionResults
                  items={items.slice(0, limit())}
                  show={show}
                  page={current}
                  library={filters?.section}
                />
              )
            }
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
            <view class="text-body text-muted min-w-0">{reply.error}</view>
            <Button
              label={t("discover-try-again")}
              onClick={() => post("schelf.browse", { section: current.section, query })}
            />
          </view>
        ) : (
          !items.length &&
          !error &&
          !found?.computer.length &&
          !packageSection && <EmptyResults page={current} library={filters?.section} />
        )}
        {packageSection}
      </view>
    );
  };
  const overlay = () => (
    <>
      {FileDetails}
      <CheckDialog />
      <ProductDialog />
      {ChangeDialog}
      {OperationError}
      {() => AccessNotice({ open: developer.account })}
      {() => developer.accountOpen() && <Account show={show} session={developer} />}
      {() => FailureDialog({ show })}
      {OptionsDialog}
      {() => Review(parcel)}
      {ChannelDialog}
      {SourceDialog}
      {KindDialog}
      {PreferenceDialog}
      <ExtensionDialog />
    </>
  );
  return (
    <>
      {() =>
        developer.active() && developer.publisher() ? (
          <Developer session={developer} publisher={developer.publisher()!} overlay={overlay} />
        ) : installing() ? (
          <Shell overlay={overlay}>
            <Parcel show={show} />
          </Shell>
        ) : (
          <Shell
            overlay={overlay}
            actions={() => {
              const current = page();
              if (current.query || current.product || current.extension) return null;
              if (current.section === "sources") return AddSource;
              if (current.section === "installed")
                return <ToolbarButton icon="layers" label={t("title-sources")} onClick={() => go("sources")} />;
              return null;
            }}
            leading={arrows}
            sidebar={parcel ? undefined : sidebar}
            title={
              <PageTitle
                text={() => {
                  const current = page();
                  if (current.extension) return extensionTitle();
                  return (pastHeading() ? activeProduct()?.name : null) ?? pageTitle(current);
                }}
              />
            }
          >
            {() => {
              const current = page();
              const updates = current.section === "updates" && !current.product && !current.query;
              return (
                <Scroll fill={updates} transition={transition} onOffset={current.product ? productOffset : undefined}>
                  {updates ? Updates : <PageBody>{() => content(current)}</PageBody>}
                </Scroll>
              );
            }}
          </Shell>
        )
      }
    </>
  );
}
