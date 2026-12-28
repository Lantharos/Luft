import { Icon, IconButton, NavItem, Scroll, Search, Shell, colors, t } from "@luft/porcelain";
import { Inspector } from "./art.tsx";
import { Files } from "./files.tsx";
import { browser, label, type Browser } from "./model.ts";

function Sidebar({ app }: { app: Browser }) {
  return (
    <>
      <Search value={app.query} onChange={app.search} placeholder={t("rover-sidebar-search")} />
      <Scroll>
        {() =>
          app.places()?.map((place) => (
            <view
              class="flex-col"
              style={{ margin: [place.icon === "drive-harddisk" ? 14 : 0, 0, place.icon === "user-home" ? 9 : 0, 0] }}
            >
              <NavItem
                icon={place.icon}
                label={label(place)}
                selected={() => app.location() === place.uri}
                onClick={() => app.visit(place.uri)}
              />
            </view>
          ))
        }
      </Scroll>
    </>
  );
}

function History({ app }: { app: Browser }) {
  return (
    <view class="items-center gap-1">
      <IconButton
        icon="go-previous"
        label={t("rover-toolbar-back")}
        disabled={() => !app.previous().length}
        onClick={app.back}
      />
      <IconButton icon="go-next" label={t("rover-toolbar-forward")} disabled={() => !app.next().length} onClick={app.forward} />
      <IconButton icon="arrow-up" label={t("rover-toolbar-parent")} disabled={() => !app.folder()?.parent} onClick={app.up} />
    </view>
  );
}

function Path({ app }: { app: Browser }) {
  return (
    <view class="items-center min-w-0 gap-1.5 overflow-hidden">
      {() =>
        app
          .folder()
          ?.path.slice(-2, -1)
          .map((place) => (
            <view class="items-center gap-1">
              <view
                class="px-1.5 py-1.5 rounded-lg hover:bg-hover"
                accessibility={{ role: "button", label: label(place) }}
                onClick={() => app.visit(place.uri)}
              >
                <view class="text-[15px] text-muted truncate max-w-[118px]">{label(place)}</view>
              </view>
              <Icon name="go-next" color={colors.muted} size={14} />
            </view>
          ))
      }
      <view class="text-[17px] font-semibold text-text truncate min-w-0">
        {() => {
          const current = app.current();
          return current && label(current);
        }}
      </view>
    </view>
  );
}

function Actions({ app }: { app: Browser }) {
  return (
    <view class="items-center gap-1.5">
      <IconButton
        icon="view-reveal"
        label={t("rover-more-show-hidden")}
        selected={app.hidden}
        onClick={() => app.showHidden(!app.hidden())}
      />
      <view class="items-center rounded-xl bg-raised p-0.5">
        <IconButton
          icon="view-grid"
          label={t("rover-view-grid")}
          selected={() => !app.list()}
          onClick={() => app.showList(false)}
        />
        <IconButton icon="view-list" label={t("rover-view-list")} selected={app.list} onClick={() => app.showList(true)} />
      </view>
      <IconButton
        icon="sidebar-show-right"
        label={t("rover-details")}
        selected={app.details}
        onClick={() => app.showDetails(!app.details())}
      />
    </view>
  );
}

function Status({ app }: { app: Browser }) {
  return (
    <view class="items-center gap-4 h-[39px] px-6 shrink-0">
      <view class="text-[13px] text-muted grow min-w-0 truncate">
        {() => {
          const count = app.files().length;
          return app.selected() ? t("rover-status-selected", { count, selected: 1 }) : t("rover-status-items", { count });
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
  return (
    <Shell
      sidebar={<Sidebar app={app} />}
      leading={<History app={app} />}
      title={<Path app={app} />}
      actions={<Actions app={app} />}
    >
      <view class="flex-row grow min-h-0 overflow-hidden">
        <Files app={app} />
        {() => app.details() && <Inspector app={app} />}
      </view>
      <Status app={app} />
    </Shell>
  );
}
