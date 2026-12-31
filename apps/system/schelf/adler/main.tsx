import { createEffect, createMemo, createSignal, onKey, post, requestClose, untrack } from "@lantharos/adler";
import {
  dialogOpen,
  HistoryButtons,
  PageBody,
  PageTitle,
  Scroll,
  Shell,
  Sidebar,
  SidebarItem,
  sidebarOpen,
  Spinner,
  textFocused,
  ToolbarButton,
  t,
} from "@luft/kontur";
import { LibraryPage } from "./browse/installed.tsx";
import { Listing } from "./browse/listing.tsx";
import { SearchPage } from "./browse/search.tsx";
import { categories, pageTitle, primary, searchesInstalled, type Collection, type Section } from "./catalog.ts";
import { ChangeDialog } from "./developer/change.tsx";
import { Developer } from "./developer/mode.tsx";
import { developerSession } from "./developer/session.ts";
import { Discover } from "./discover/index.tsx";
import { ExtensionPage } from "./extensions/page.tsx";
import { listenToExtensions } from "./extensions/state.tsx";
import { listenToFailures, SidebarProgress } from "./management/activity.tsx";
import { FileDetails, installer, Parcel } from "./management/files.tsx";
import { AddSource, Sources } from "./management/sources.tsx";
import { createNavigation } from "./navigation.ts";
import { ProductPage } from "./product/page.tsx";
import { Account, AccessNotice, observeProfile, profile } from "./store/account.tsx";
import { checkOnce, listen } from "./store/actions.ts";
import { watchStore } from "./store/data.ts";
import { loadPictures } from "./store/pictures.ts";
import { route } from "./store/routing.ts";
import { Updates } from "./updates/page.tsx";

declare const schelfCollection: Collection;
const collection = schelfCollection;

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
  const navigation = createNavigation(parcel);
  const { page, place, back, forward, show, configure } = navigation;
  const developer = developerSession();
  const [title, setTitle] = createSignal("");
  const installing = createMemo(() => page().section === "files" && !page().product && !page().query);

  loadPictures();
  observeProfile();
  listen();
  listenToExtensions();
  listenToFailures(show);
  post("schelf.inventory", null);
  const visit: typeof navigation.visit = (destination) => {
    developer.leave();
    developer.close();
    navigation.visit(destination);
  };
  const go = (section: Section) => {
    developer.leave();
    navigation.go(section);
  };
  if (!parcel) {
    watchStore();
    route(visit, collection.items);
  }
  createEffect(() => {
    const { section, query, product } = page();
    if (!product && !query && (section === "updates" || section === "installed")) checkOnce();
  });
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
        selected={() => page().section === id && (!page().query || searchesInstalled(page().section))}
        onClick={() => go(id as Section)}
      />
    ));
  const sidebar = () => (
    <Sidebar
      value={() => page().query ?? ""}
      onChange={navigation.search}
      label={t("sidebar-search")}
      placeholder={() => t(searchesInstalled(page().section) ? "sidebar-search-installed" : "sidebar-search")}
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
      canBack={navigation.canBack}
      canForward={navigation.canForward}
      backLabel={t("ui-dialog-back")}
      forwardLabel={t("title-forward")}
    />
  );
  const actions = () => {
    const { section, query, product, extension } = page();
    if (query || product || extension) return null;
    if (section === "sources") return AddSource;
    return (
      section === "installed" && (
        <ToolbarButton icon="layers" label={t("title-sources")} onClick={() => go("sources")} />
      )
    );
  };
  const content = () => {
    const { section, query, product, extension, subpage } = untrack(page);
    if (extension)
      return (
        <ExtensionPage
          id={extension}
          subpage={subpage}
          title={setTitle}
          enter={(subpage) => visit({ section, extension, subpage })}
          back={back}
        />
      );
    if (product) return <ProductPage item={product} title={setTitle} show={show} go={go} configure={configure} />;
    if (query)
      return (
        <SearchPage
          section={section}
          query={() => page().query?.trim() ?? ""}
          collection={collection}
          show={show}
          searchStore={() => visit({ section: "discover", query: page().query })}
        />
      );
    if (section === "discover") return <Discover collection={collection} show={show} go={go} />;
    if (section === "installed") return <LibraryPage collection={collection} show={show} configure={configure} />;
    if (section === "sources") return <Sources />;
    return <Listing section={section} collection={collection} show={show} />;
  };
  const overlay = () => (
    <>
      {FileDetails}
      {ChangeDialog}
      {() => AccessNotice({ open: developer.account })}
      {() => developer.accountOpen() && <Account show={show} session={developer} />}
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
            actions={actions}
            leading={arrows}
            sidebar={parcel ? undefined : sidebar}
            title={
              <PageTitle
                text={() => {
                  const current = page();
                  return current.product || current.extension ? title() : pageTitle(current);
                }}
              />
            }
          >
            {() => {
              place();
              const { section, query, product, offset } = untrack(page);
              const updates = section === "updates" && !product && !query;
              return (
                <Scroll
                  fill={updates || !!query}
                  transition={navigation.transition()}
                  start={offset}
                  onOffset={navigation.scrolled}
                  reveal={query ? () => (page(), [0, 0]) : undefined}
                >
                  {updates ? <Updates /> : <PageBody>{content()}</PageBody>}
                </Scroll>
              );
            }}
          </Shell>
        )
      }
    </>
  );
}
