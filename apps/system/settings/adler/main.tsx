import { createEffect, createMemo, keep, render, untrack } from "@lantharos/adler";
import { closeDialogs, HistoryButtons, Page, PageTitle, Shell, t } from "@lantharos/kontur";
import { policy, show } from "./commands";
import { ProfileEditor } from "./connections/network/profile/editor";
import { pages, type Navigation } from "./pages";
import { setActiveTint } from "./shared/tints";
import { createHistory } from "./shell/history";
import { followLaunches, requestSection, setThemeFiles, startPath } from "./shell/launch";
import { destination, firstSection, tintOf } from "./shell/sections";
import { SettingsSidebar, titleOf } from "./shell/sidebar";
import { allowedPath, visible } from "./shell/visibility";

/** Everything here is up to an organization. */
function Closed() {
  requestSection();
  closeDialogs();
  void show();
  return (
    <Shell title={<PageTitle text={() => t("settings-page-home")} />}>
      <view class="grow items-center justify-center text-muted">{t("ui-row-managed")}</view>
    </Shell>
  );
}

function Settings() {
  const path = startPath();
  requestSection(path);
  const history = createHistory(destination(path) ?? firstSection() ?? "home");
  const { current, profile, open, back, forward, canBack, canForward } = history;

  createEffect(() => {
    policy();
    setActiveTint(tintOf(current()));
    void show(current());
  });
  keep(current);
  followLaunches((path) => {
    const id = destination(path);
    if (id) open(id, path);
  });

  const navigation: Navigation = {
    open,
    visible,
    editProfile: (path) => {
      closeDialogs();
      open("network", undefined, path);
    },
  };
  return (
    <Shell
      title={<PageTitle text={() => (profile() ? t("settings-network-connection-settings") : titleOf(current()))} />}
      sidebar={<SettingsSidebar current={current} open={open} />}
      leading={<HistoryButtons onBack={back} onForward={forward} canBack={canBack} canForward={canForward} />}
    >
      {() => {
        policy();
        const Content = pages[current()].body;
        const connection = profile();
        return (
          <Page fill={false} transition={history.transition()}>
            {connection ? <ProfileEditor path={connection} back={back} /> : <Content {...navigation} />}
          </Page>
        );
      }}
    </Shell>
  );
}

function Main() {
  const open = createMemo(() => !!firstSection());
  createEffect(() => {
    if (!allowedPath("appearance/themes")) setThemeFiles([]);
  });
  return (
    <view class="w-full h-full">
      {() => {
        const Content = open() ? Settings : Closed;
        return untrack(() => <Content />);
      }}
    </view>
  );
}

render(Main);
