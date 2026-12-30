import { createEffect, createSignal, onCloseRequest, quit } from "@lantharos/adler";
import { searchShortcut, SearchResults } from "./navigation/search.tsx";
import { bytes, ConfirmDialog, openDialog, PageTransition, SidePanel, Slider, Shell, t } from "@luft/kontur";
import { FileDialogs } from "./dialogs/index.tsx";
import { Progress } from "./files/progress.tsx";
import { DetailsPane } from "./details/pane.tsx";
import { Actions, History } from "./toolbar.tsx";
import { Files } from "./files.tsx";
import { browser, type Browser } from "./model.ts";
import { Address } from "./navigation/address.tsx";
import { Columns } from "./navigation/columns.tsx";
import { DriveNotice, Sidebar } from "./sidebar/index.tsx";
import { followServers } from "./navigation/servers/state.tsx";
import { sizes } from "./navigation/preferences.ts";
import { tabs, TabStrip, type Tabs } from "./navigation/tabs.tsx";

function Status({ app, tabs }: { app: Browser; tabs: Tabs }) {
  return (
    <view class="items-center gap-4 h-9 px-6 shrink-0">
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
      {() =>
        app.view() === "grid" && (
          <view class="w-24">
            <Slider
              label={t("rover-more-icon-size")}
              current={() => sizes.indexOf(tabs.grid())}
              apply={(step) => tabs.setGrid(sizes[step]!)}
              max={sizes.length - 1}
              step={1}
              format={(step) => `${sizes[step]}`}
            />
          </view>
        )
      }
    </view>
  );
}

export function Main() {
  const app = browser();
  followServers(app);
  let stay: (() => void) | undefined;
  onCloseRequest(() => {
    if (!app.busy()) return quit();
    stay?.();
    stay = openDialog((close) => (
      <ConfirmDialog
        title={t("rover-closing-title")}
        detail={t("rover-closing-description")}
        action={t("rover-closing-close")}
        cancel={t("rover-closing-keep")}
        onConfirm={quit}
        onClose={close}
      />
    ));
  });
  createEffect(() => {
    if (!app.busy()) stay?.();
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
      overlay={<FileDialogs app={app} />}
    >
      <TabStrip tabs={windows} app={app} />
      <DriveNotice app={app} />
      <view class="flex-row grow min-h-0 overflow-hidden" onLayout={layout}>
        <view class="flex-col grow w-0 min-h-0">
          <view class="grow min-h-0">
            <PageTransition
              location={app.location}
              depth={() => app.previous().length}
              view={() => (app.searching() ? "search" : app.view())}
            >
              {() =>
                app.searching() ? (
                  <SearchResults app={app} />
                ) : app.view() === "columns" ? (
                  <Columns app={app} tabs={windows} />
                ) : (
                  <Files app={app} tabs={windows} />
                )
              }
            </PageTransition>
          </view>
          {() => !app.searching() && <Status app={app} tabs={windows} />}
        </view>
        <SidePanel open={() => !app.searching() && app.details()} overlay={compact}>
          {() => <DetailsPane app={app} />}
        </SidePanel>
        <Progress app={app} />
      </view>
    </Shell>
  );
}
