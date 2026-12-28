import { createSignal } from "@lantharos/adler";
import { findOpen, FindDialog } from "./navigation/search.tsx";
import { IconButton, Shell, ToolbarGroup, t } from "@luft/porcelain";
import { ActionsMenu, FileDialogs } from "./actions.tsx";
import { Inspector } from "./art.tsx";
import { Files } from "./files.tsx";
import { browser, type Browser } from "./model.ts";
import { Address } from "./navigation/address.tsx";
import { Columns } from "./navigation/columns.tsx";
import { Sidebar, serverOpen, ServerDialog } from "./navigation/sidebar.tsx";
import { tabs, TabStrip, type Tabs } from "./navigation/tabs.tsx";

function History({ app }: { app: Browser }) {
  return (
    <ToolbarGroup>
      <IconButton
        icon="go-previous"
        label={t("rover-toolbar-back")}
        disabled={() => !app.previous().length}
        onClick={app.back}
      />
      <IconButton icon="go-next" label={t("rover-toolbar-forward")} disabled={() => !app.next().length} onClick={app.forward} />
      <IconButton icon="arrow-up" label={t("rover-toolbar-parent")} disabled={() => !app.folder()?.parent} onClick={app.up} />
    </ToolbarGroup>
  );
}

function Actions({ app, tabs }: { app: Browser; tabs: Tabs }) {
  return (
    <view class="items-center gap-2 shrink-0">
      <ToolbarGroup>
        <IconButton
          icon="view-grid"
          label={t("rover-view-grid")}
          selected={() => !tabs.columns() && !app.list()}
          onClick={() => tabs.view("grid")}
        />
        <IconButton
          icon="view-list"
          label={t("rover-view-list")}
          selected={() => !tabs.columns() && app.list()}
          onClick={() => tabs.view("list")}
        />
        <IconButton
          icon="columns-3"
          label={t("rover-view-columns")}
          selected={tabs.columns}
          onClick={() => tabs.view("columns")}
        />
      </ToolbarGroup>
      <ToolbarGroup>
        <IconButton
          icon="sidebar-show-right"
          label={t("rover-details")}
          selected={app.details}
          onClick={() => app.showDetails(!app.details())}
        />
        <IconButton icon="plus" label={t("rover-new-tab")} onClick={() => tabs.add()} />
        <ActionsMenu app={app} tabs={tabs} />
      </ToolbarGroup>
    </view>
  );
}

function Status({ app }: { app: Browser }) {
  return (
    <view class="items-center gap-4 h-[39px] px-6 shrink-0">
      <view class="text-[13px] text-muted grow min-w-0 truncate">
        {() => {
          const count = app.files().length,
            selected = app.selectedEntries().length;
          return selected ? t("rover-status-selected", { count, selected }) : t("rover-status-items", { count });
        }}
      </view>
      <view class="text-[13px] text-muted">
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
  return (
    <Shell
      locationBar
      sidebar={<Sidebar app={app} tabs={windows} />}
      leading={<History app={app} />}
      title={<Address app={app} tabs={windows} />}
      actions={<Actions app={app} tabs={windows} />}
      overlay={
        <>
          <FileDialogs app={app} />
          {() => findOpen() && <FindDialog app={app} />}
          {() => serverOpen() && <ServerDialog app={app} />}
        </>
      }
    >
      <TabStrip tabs={windows} app={app} />
      <view class="flex-row grow min-h-0 overflow-hidden" onLayout={layout}>
        {() => (windows.columns() ? <Columns app={app} tabs={windows} /> : <Files app={app} tabs={windows} />)}
        {() =>
          app.details() && (
            <view class="shrink-0 bg-surface" style={() => (compact() ? { position: "absolute", inset: [0, 0, 0, null] } : {})}>
              <Inspector app={app} />
            </view>
          )
        }
      </view>
      <Status app={app} />
    </Shell>
  );
}
