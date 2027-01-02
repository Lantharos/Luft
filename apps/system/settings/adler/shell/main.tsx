import { createEffect, createMemo, feed, post, untrack } from "@lantharos/adler";
import { closeDialogs, dialogOpen, HistoryButtons, PageBody, PageTitle, Scroll, Shell, t } from "@lantharos/kontur";
import { useDevices } from "../shared/bridge";
import { ProfileEditor } from "../connections/network/profile";
import { Notices } from "../shared/dialogs";
import { pages, type Navigation } from "../pages";
import { computer } from "../shared/system";
import { setActiveTint } from "../shared/tints";
import { createHistory } from "./history";
import { launchPath, requestSection, setThemeFiles } from "./launch";
import { destination, firstSection, tintOf } from "./sections";
import { SettingsSidebar, titleOf } from "./sidebar";
import { allowedPath, policy, visible } from "./visibility";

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
      leading={
        <HistoryButtons
          back={back}
          forward={forward}
          canBack={canBack}
          canForward={canForward}
          backLabel={t("settings-navigate-back")}
          forwardLabel={t("settings-navigate-forward")}
        />
      }
      overlay={<Notices />}
    >
      {() => {
        policy();
        const Page = pages[current()].body;
        const connection = profile();
        return (
          <Scroll transition={history.transition()}>
            <PageBody>
              {() => failed() && <view class="px-4 pb-3 text-body text-danger">{t("settings-change-failed")}</view>}
              {connection ? <ProfileEditor path={connection} back={back} /> : <Page {...navigation} />}
            </PageBody>
          </Scroll>
        );
      }}
    </Shell>
  );
}
