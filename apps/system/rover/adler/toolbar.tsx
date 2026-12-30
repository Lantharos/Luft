import { createMemo } from "@lantharos/adler";
import { Button, HistoryButtons, MenuButton, Segmented, ToolbarButton, t, type MenuItem } from "@luft/kontur";
import { moreMenu } from "./menus/files.ts";
import { sortMenu } from "./menus/sort.ts";
import type { Browser } from "./model.ts";
import type { Tabs } from "./navigation/tabs.tsx";

const views = { list: "view-list", grid: "view-grid", columns: "columns-3" };
type View = keyof typeof views;

export function History({ app }: { app: Browser }) {
  return (
    <HistoryButtons
      blocked={() => !!app.dialog()}
      back={app.back}
      forward={app.forward}
      canBack={() => !!app.previous().length}
      canForward={() => !!app.next().length}
      backLabel={t("rover-toolbar-back")}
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

function newMenu(app: Browser, tabs: Tabs): MenuItem[][] {
  const ctrl = t("rover-key-ctrl");
  const tab = [{ label: t("rover-new-tab"), icon: "windows", run: () => tabs.add(), hint: `${ctrl}+T` }];
  if (app.virtual()) return [tab];
  return [
    [
      {
        label: t("rover-new-folder"),
        icon: "folder-plus",
        run: () => app.create("folder"),
        hint: `${ctrl}+${t("rover-key-shift")}+N`,
      },
      { label: t("rover-new-file"), icon: "file-plus", run: () => app.create("file") },
    ],
    tab,
  ];
}

function TrashActions({ app }: { app: Browser }) {
  return (
    <view class="items-center gap-2 mr-1">
      <Button
        label={t("rover-trash-restore")}
        onClick={app.recover}
        disabled={() => !!app.busy() || !app.selectedEntries().length}
      />
      <Button destructive label={t("rover-empty-trash")} onClick={app.emptyTrash} disabled={() => !!app.busy()} />
    </view>
  );
}

export function Actions({ app, tabs }: { app: Browser; tabs: Tabs }) {
  const trashed = createMemo(() => app.trash() && app.trashItems().length > 0);
  return (
    <view class="items-center gap-1 shrink-0">
      {() => trashed() && <TrashActions app={app} />}
      {() =>
        !app.special() &&
        !app.searching() && (
          <view class="mr-1">
            <Segmented<View>
              label={t("rover-view")}
              current={app.view}
              options={[
                ["list", t("rover-view-list")],
                ["grid", t("rover-view-grid")],
                ["columns", t("rover-view-columns")],
              ]}
              icons={(view) => views[view]}
              choose={tabs.view}
            />
          </view>
        )
      }
      {() =>
        !app.searching() && (
          <MenuButton
            toolbar
            icon={() => (app.descending() ? "arrow-down-wide-narrow" : "arrow-up-narrow-wide")}
            label={t("rover-sort")}
            groups={() => sortMenu(app, app.view() !== "columns")}
          />
        )
      }
      {() =>
        !app.trash() && <MenuButton toolbar icon="plus" label={t("rover-new")} groups={() => newMenu(app, tabs)} />
      }
      <ToolbarButton
        icon="sidebar-show-right"
        label={t("rover-details")}
        selected={app.details}
        onClick={() => app.showDetails(!app.details())}
      />
      <MenuButton toolbar icon="ellipsis" label={t("rover-more")} groups={() => moreMenu(app)} />
    </view>
  );
}
