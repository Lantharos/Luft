import { HistoryButtons, MenuButton, Segmented, ToolbarButton, t, type MenuItem } from "@luft/kontur";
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

export function Actions({ app, tabs }: { app: Browser; tabs: Tabs }) {
  return (
    <view class="items-center gap-1 shrink-0">
      {() =>
        !app.special() && (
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
      <MenuButton
        toolbar
        icon={() => (app.descending() ? "arrow-down-wide-narrow" : "arrow-up-narrow-wide")}
        label={t("rover-sort")}
        groups={() => sortMenu(app, app.view() !== "columns")}
      />
      <MenuButton toolbar icon="plus" label={t("rover-new")} groups={() => newMenu(app, tabs)} />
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
