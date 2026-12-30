import { HistoryButtons, Segmented, ToolbarButton, t } from "@luft/kontur";
import { ActionsMenu, sortItems } from "./actions.tsx";
import { PickerMenu } from "./chooser/menu.tsx";
import type { Browser } from "./model.ts";
import type { Tabs } from "./navigation/tabs.tsx";

const views = { list: "view-list", grid: "view-grid", columns: "columns-3" };
type View = keyof typeof views;

export function History({ app }: { app: Browser }) {
  return (
    <HistoryButtons
      blocked={() => !!app.dialog() || !!app.menu()}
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

export function Actions({ app, tabs }: { app: Browser; tabs: Tabs }) {
  return (
    <view class="items-center gap-1 shrink-0">
      {() =>
        !app.special() && (
          <view class="mr-1">
            <Segmented<View>
              label={t("rover-view")}
              current={() => (tabs.columns() ? "columns" : app.list() ? "list" : "grid")}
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
      <PickerMenu
        icon={() => (app.descending() ? "arrow-down-wide-narrow" : "arrow-up-narrow-wide")}
        label={t("rover-sort")}
        items={() => sortItems(app, app.list() && !tabs.columns())}
      />
      <PickerMenu
        icon="plus"
        label={t("rover-new")}
        items={() => [
          ...(app.virtual()
            ? []
            : [
                {
                  label: t("rover-new-folder"),
                  icon: "folder-plus",
                  run: () => app.create("folder"),
                  hint: `${t("rover-key-ctrl")}+${t("rover-key-shift")}+N`,
                },
                { label: t("rover-new-file"), icon: "file-plus", run: () => app.create("file") },
              ]),
          {
            label: t("rover-new-tab"),
            icon: "windows",
            run: () => tabs.add(),
            hint: `${t("rover-key-ctrl")}+T`,
            divider: !app.virtual(),
          },
        ]}
      />
      <ToolbarButton
        icon="sidebar-show-right"
        label={t("rover-details")}
        selected={app.details}
        onClick={() => app.showDetails(!app.details())}
      />
      <ActionsMenu app={app} tabs={tabs} />
    </view>
  );
}
