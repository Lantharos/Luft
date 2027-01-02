import { createEffect, createMemo, untrack } from "@lantharos/adler";
import { feed, post } from "@lantharos/adler/shell";
import { closeDialogs, dialogOpen, HistoryButtons, Page, PageTitle, Shell, t } from "@lantharos/kontur";
import { useDevices } from "./shared/bridge";
import { ProfileEditor } from "./connections/network/profile/editor";
import { pages, type Navigation } from "./pages";
import { computer } from "./shared/system";
import { setActiveTint } from "./shared/tints";
import { createHistory } from "./shell/history";
import { launchPath, requestSection, setThemeFiles } from "./shell/launch";
import { destination, firstSection, tintOf } from "./shell/sections";
import { SettingsSidebar, titleOf } from "./shell/sidebar";
import { allowedPath, policy, visible } from "./shell/visibility";

/** Everything here is up to an organization. */
function Closed() {
  requestSection();
  closeDialogs();
  post("settings.watch", "");
  return (
    <Shell title={<PageTitle text={() => t("settings-page-home")} />}>
      <view class="grow items-center justify-center text-muted">{t("ui-row-managed")}</view>
    </Shell>
  );
}

export function Main() {
  const ready = feed<boolean>("settings.ready");
  const open = createMemo(() => ready() && !!firstSection());
  let launching = true;
  createEffect(() => {
    if (ready() && !allowedPath("appearance/themes")) setThemeFiles([]);
  });
  return (
    <view class="w-full h-full">
      {() => {
        if (ready() === undefined) return null;
        if (!ready())
          return (
            <view class="w-full h-full items-center justify-center bg-surface text-text">
              {t("settings-schemas-unavailable")}
            </view>
          );
        const launched = launching;
        launching = false;
        const Content = open() ? Settings : Closed;
        return untrack(() => <Content launched={launched} />);
      }}
    </view>
  );
}

/** Follows what other apps ask to see, once no dialog is in the way. */
function followLinks(launched: boolean, open: (path: string | undefined) => void) {
  const activation = feed<string[]>("settings.activate");
  let handled = launched ? undefined : untrack(activation);
  const waiting: string[][] = [];
  createEffect(() => {
    const args = activation();
    if (args && args !== handled) {
      waiting.push(args);
      handled = args;
    }
    if (!waiting.length || dialogOpen()) return;
    untrack(() => open(launchPath(waiting.splice(0).flat())));
  });
}

function Settings({ launched }: { launched: boolean }) {
  const path = launched ? launchPath(computer().args) : undefined;
  requestSection(path);
  const history = createHistory(destination(path) ?? firstSection() ?? "home");
  const { current, profile, open, back, forward, canBack, canForward } = history;

  useDevices(() => profile() ?? current());
  createEffect(() => {
    policy();
    setActiveTint(tintOf(current()));
    post("settings.watch", current());
    post("window.keep", current());
  });
  followLinks(launched, (path) => {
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
  const failed = feed<boolean>("settings.error");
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
            {() => failed() && <view class="px-4 pb-3 text-body text-danger">{t("settings-change-failed")}</view>}
            {connection ? <ProfileEditor path={connection} back={back} /> : <Content {...navigation} />}
          </Page>
        );
      }}
    </Shell>
  );
}
