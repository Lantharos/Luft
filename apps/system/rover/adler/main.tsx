import { AppDialogs } from "./connections/apps.tsx";
import { FolderStyle } from "./navigation/look.tsx";
import { createEffect, createSignal, onCloseRequest, quit } from "@lantharos/adler";
import { searchShortcut, SearchResults } from "./navigation/search.tsx";
import {
  bytes,
  PageTransition,
  SidePanel,
  Button,
  Dialog,
  ToolbarButton,
  Shell,
  HistoryButtons,
  t,
} from "@luft/kontur";
import { ActionsMenu, FileDialogs } from "./actions.tsx";
import { Progress } from "./files/progress.tsx";
import { Inspector } from "./art.tsx";
import { Files } from "./files.tsx";
import { browser, type Browser } from "./model.ts";
import { Address } from "./navigation/address.tsx";
import { Columns } from "./navigation/columns.tsx";
import { DriveNotice, Sidebar, driveDialog } from "./navigation/sidebar.tsx";
import { ServerDialogs } from "./navigation/server.tsx";
import { ConnectionDialogs } from "./connections/index.tsx";
import { tabs, TabStrip, type Tabs } from "./navigation/tabs.tsx";

function History({ app }: { app: Browser }) {
  return (
    <HistoryButtons
      blocked={() => !!app.dialog() || !!app.menu()}
      back={app.back}
      forward={app.forward}
      canBack={() => !!app.previous().length}
      canForward={() => !!app.next().length}
      backLabel={t("ui-dialog-back")}
      forwardLabel={t("rover-toolbar-forward")}
    >
      <ToolbarButton
        icon="arrow-up"
        label={t("rover-toolbar-parent")}
        disabled={() => !app.folder()?.parent}
        onClick={app.up}
      />
    </HistoryButtons>
  );
}

function Actions({ app, tabs }: { app: Browser; tabs: Tabs }) {
  return (
    <view class="items-center gap-3 shrink-0">
      {() =>
        !app.special() && (
          <view class="items-center gap-1">
            <ToolbarButton
              icon="view-grid"
              label={t("rover-view-grid")}
              selected={() => !tabs.columns() && !app.list()}
              onClick={() => tabs.view("grid")}
            />
            <ToolbarButton
              icon="view-list"
              label={t("rover-view-list")}
              selected={() => !tabs.columns() && app.list()}
              onClick={() => tabs.view("list")}
            />
            <ToolbarButton
              icon="columns-3"
              label={t("rover-view-columns")}
              selected={tabs.columns}
              onClick={() => tabs.view("columns")}
            />
          </view>
        )
      }
      <view class="items-center gap-1">
        <ToolbarButton
          icon="sidebar-show-right"
          label={t("rover-details")}
          selected={app.details}
          onClick={() => app.showDetails(!app.details())}
        />
        <ToolbarButton icon="plus" label={t("rover-new-tab")} onClick={() => tabs.add()} />
        <ActionsMenu app={app} tabs={tabs} />
      </view>
    </view>
  );
}

function Status({ app }: { app: Browser }) {
  return (
    <view class="items-center gap-4 h-[39px] px-6 shrink-0">
      <view class="absolute top-0 left-0 right-0 h-px bg-line" />
      <view class="text-caption text-muted grow min-w-0 truncate">
        {() => {
          const count = app.files().length;
          const entries = app.selectedEntries();
          if (!entries.length) return t("rover-status-items", { count });
          const total = entries.reduce((sum, entry) => sum + (entry.directory ? 0 : entry.bytes), 0);
          const selection = { count, selected: entries.length };
          return total
            ? t("rover-status-selected-size", { ...selection, size: bytes(total) })
            : t("rover-status-selected", selection);
        }}
      </view>
      <view class="text-caption text-muted">
        {() => {
          const size = app.folder()?.free;
          return size && t("rover-status-free", { size });
        }}
      </view>
    </view>
  );
}

export function Main() {
  const app = browser();
  const [closing, ask] = createSignal(false);
  onCloseRequest(() => {
    if (app.busy()) ask(true);
    else quit();
  });
  createEffect(() => {
    if (!app.busy()) ask(false);
  });
  searchShortcut();
  const [compact, resize] = createSignal(false);
  let inspector = app.details();
  function layout(width: number) {
    if (compact() === width < 530) return;
    resize(width < 530);
    if (compact()) {
      inspector = app.details();
      app.showDetails(false);
    } else app.showDetails(inspector);
  }
  const windows = tabs(app);
  const location = Symbol("location");
  return (
    <Shell
      locationBar={location}
      sidebar={<Sidebar app={app} tabs={windows} />}
      leading={<History app={app} />}
      title={<Address id={location} app={app} tabs={windows} />}
      actions={<Actions app={app} tabs={windows} />}
      overlay={
        <>
          {() => !closing() && <FileDialogs app={app} />}
          {driveDialog}
          <FolderStyle />
          <ConnectionDialogs app={app} />
          <AppDialogs />
          <ServerDialogs />
          {() =>
            closing() && (
              <Dialog
                title={t("rover-closing-title")}
                onClose={() => ask(false)}
                actions={
                  <>
                    <Button label={t("rover-closing-keep")} onClick={() => ask(false)} />
                    <Button primary destructive label={t("rover-closing-close")} onClick={quit} />
                  </>
                }
              >
                <view class="text-body">{t("rover-closing-description")}</view>
              </Dialog>
            )
          }
        </>
      }
    >
      <TabStrip tabs={windows} app={app} />
      <DriveNotice app={app} />
      <view class="flex-row grow min-h-0 overflow-hidden" onLayout={layout}>
        <PageTransition
          location={app.location}
          depth={() => app.previous().length}
          view={() => (app.searching() ? "search" : windows.columns() ? "columns" : app.list() ? "list" : "grid")}
        >
          {() =>
            app.searching() ? (
              <SearchResults app={app} />
            ) : windows.columns() ? (
              <Columns app={app} tabs={windows} />
            ) : (
              <Files app={app} tabs={windows} />
            )
          }
        </PageTransition>
        <SidePanel open={() => !app.searching() && app.details()} overlay={compact}>
          {() => <Inspector app={app} />}
        </SidePanel>
        <Progress app={app} />
      </view>
      {() => !app.searching() && <Status app={app} />}
    </Shell>
  );
}
