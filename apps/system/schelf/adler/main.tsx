import { createEffect, createMemo, createSignal, onKey, render, requestClose, untrack } from "@lantharos/adler";
import {
  dialogOpen,
  HistoryButtons,
  Page,
  PageTitle,
  Scroll,
  Shell,
  Sidebar,
  SidebarItem,
  sidebarOpen,
  Spinner,
  t,
  textFocused,
  ToolbarButton,
  type IconName,
} from "@lantharos/kontur";
import { LibraryPage } from "./browse/installed.tsx";
import { Listing } from "./browse/listing.tsx";
import { SearchPage } from "./browse/search.tsx";
import { categories, pageTitle, primary, searchesInstalled, type Section } from "./catalog.ts";
import { file, inventory, profile, refreshInventory } from "./commands.ts";
import { Approvals } from "./developer/approval.tsx";
import { ChangeDialog } from "./developer/change.tsx";
import { Developer } from "./developer/mode.tsx";
import { developerSession } from "./developer/session.ts";
import { Discover } from "./discover/index.tsx";
import { ExtensionPage } from "./extensions/page.tsx";
import { InstallerPage } from "./installer/page.tsx";
import { SidebarProgress } from "./management/activity.tsx";
import { Closed } from "./management/opening.tsx";
import { forgetFinished } from "./management/operations.ts";
import { AddSource, Sources } from "./management/sources.tsx";
import { createNavigation } from "./navigation.ts";
import { ProductPage } from "./product/page.tsx";
import { AccessNotice, AccountDialog } from "./store/account.tsx";
import { watchStore } from "./store/data.ts";
import { route } from "./store/routing.ts";
import { checkOnce, followChanges, waiting } from "./updates/look.ts";
import { Updates } from "./updates/page.tsx";

/** Whether this window is for a file instead of the store. */
const forFile = !!file();

function Waiting() {
  return () => !!waiting() && <view class="text-body text-muted tabular-nums pr-1">{waiting()}</view>;
}

const entries = <Id extends Section>(map: Record<Id, IconName>) => Object.entries(map) as [Id, IconName][];

function Store() {
  const navigation = createNavigation(forFile);
  const { page, place, back, forward, show, configure } = navigation;
  const developer = developerSession();
  const [title, setTitle] = createSignal("");
  const installing = createMemo(() => page().section === "files" && !page().product && !page().query);

  const visit: typeof navigation.visit = (destination) => {
    developer.leave();
    developer.close();
    navigation.visit(destination);
  };
  const go = (section: Section) => {
    developer.leave();
    navigation.go(section);
  };
  if (!forFile) route(visit);
  onKey((key) => {
    if (dialogOpen() || sidebarOpen() || developer.active()) return;
    if (key.key === "Escape" && !textFocused()) installing() ? requestClose() : back();
  });

  const link = (id: Section, icon: IconName, label: string, groupStart = false) => (
    <SidebarItem
      icon={icon}
      groupStart={groupStart}
      label={label}
      trailing={id === "updates" ? <Waiting /> : undefined}
      selected={() => page().section === id && (!page().query || searchesInstalled(page().section))}
      onClick={() => go(id)}
    />
  );
  const sidebar = () => (
    <Sidebar
      search={{
        label: t("sidebar-search"),
        placeholder: () => t(searchesInstalled(page().section) ? "sidebar-search-installed" : "sidebar-search"),
        value: () => page().query ?? "",
        onChange: navigation.search,
      }}
      footer={
        <>
          <SidebarProgress />
          {() => {
            const user = profile()?.account;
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
      {entries(primary).map(([id, icon]) => link(id, icon, t(`sidebar-${id}`)))}
      {entries(categories).map(([id, icon], index) => link(id, icon, t(`category-${id}`), !index))}
    </Sidebar>
  );
  const arrows = () => (
    <HistoryButtons onBack={back} onForward={forward} canBack={navigation.canBack} canForward={navigation.canForward} />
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
          show={show}
          searchStore={() => visit({ section: "discover", query: page().query })}
        />
      );
    if (section === "discover") return <Discover show={show} go={go} />;
    if (section === "installed") return <LibraryPage show={show} configure={configure} />;
    if (section === "sources") return <Sources />;
    return <Listing section={section} show={show} />;
  };
  const overlay = () => (
    <>
      <Closed show={show} />
      {ChangeDialog}
      <Approvals />
      <AccessNotice signIn={developer.account} />
      {() => developer.accountOpen() && <AccountDialog show={show} session={developer} />}
    </>
  );
  return (
    <>
      {() =>
        developer.active() && developer.publisher() ? (
          <Developer session={developer} publisher={developer.publisher()!} overlay={overlay} />
        ) : installing() ? (
          <Shell overlay={overlay}>
            <InstallerPage show={show} />
          </Shell>
        ) : (
          <Shell
            overlay={overlay}
            actions={actions}
            leading={arrows}
            sidebar={forFile ? undefined : sidebar}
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
              const scroll = { transition: navigation.transition(), start: offset, onOffset: navigation.scrolled };
              if (section === "updates" && !product && !query)
                return (
                  <Scroll fill {...scroll}>
                    <Updates show={show} />
                  </Scroll>
                );
              return (
                <Page fill={!!query} {...scroll} reveal={query ? () => (page(), [0, 0]) : undefined}>
                  {content()}
                </Page>
              );
            }}
          </Shell>
        )
      }
    </>
  );
}

followChanges();
forgetFinished();
void refreshInventory();
if (!forFile) {
  watchStore();
  createEffect(() => {
    if (inventory()) checkOnce();
  });
}
render(() => (
  <view class="w-full h-full">
    <Store />
  </view>
));
