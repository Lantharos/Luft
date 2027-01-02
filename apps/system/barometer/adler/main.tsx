import { createEffect, createMemo, onKey, shortcutKey, untrack } from "@lantharos/adler";
import {
  Button,
  dialogOpen,
  Loading,
  PageBody,
  PageTitle,
  PageTransition,
  Scroll,
  Segmented,
  Shell,
  Sidebar,
  SidebarItem,
  t,
  Toast,
  ToolbarButton,
} from "@lantharos/kontur";
import { devices, latest } from "./monitor/monitor.ts";
import { change, ready, settings } from "./monitor/settings.ts";
import { open, page, TASKS } from "./page.ts";
import { openPreferences } from "./preferences.tsx";
import { resourcesOf } from "./resources/index.ts";
import { FactsButton } from "./resources/parts/facts.tsx";
import { History } from "./resources/parts/history.tsx";
import type { Resource } from "./resources/resource.ts";
import { notice, notify, open as openApp } from "./tasks/actions.tsx";
import { selection, Table } from "./tasks/table.tsx";
import { backgroundApp, finish, taskOf } from "./tasks/targets.ts";
import { query, search } from "./tasks/tree.ts";
import "./watch.ts";

const resources = createMemo(() => (devices() ? resourcesOf(devices()!, settings().showVirtual) : []));
const measured = createMemo(() => !!latest());
const resource = createMemo(() => resources().find(({ id }) => id === page()));

/** What can be done about the selected app or process. */
function Ending() {
  const chosen = createMemo(() => selection.items().find(taskOf)?.key);
  return () => {
    if (!chosen()) return;
    const line = untrack(selection.items)[0]!;
    const app = backgroundApp(line);
    return (
      <view class="items-center gap-2 mr-2">
        {app && <Button label={t("barometer-open")} onClick={() => openApp(app)} />}
        <Button
          label={t(app ? "barometer-stop" : line.kind === "process" ? "barometer-end-process" : "barometer-end-app")}
          onClick={() => finish(line)}
        />
      </view>
    );
  };
}

function Spark({ title, history }: Resource) {
  return (
    <view class="shrink-0 rounded-small bg-raised overflow-hidden" style={{ width: 66, height: 32 }}>
      <History label={title} {...history} small />
    </view>
  );
}

function Window() {
  createEffect(() => {
    if (devices() && page() !== TASKS && !resource()) open(TASKS);
  });
  onKey((key) => {
    if (!key.ctrl || shortcutKey(key) !== "comma" || dialogOpen()) return;
    openPreferences();
    return true;
  });
  return (
    <Shell
      overlay={<Toast current={notice} dismiss={() => notify(null)} />}
      title={<PageTitle text={() => resource()?.title ?? t("barometer-apps-title")} />}
      actions={() => {
        const shown = resource();
        if (shown) return <FactsButton title={shown.title} facts={shown.facts} />;
        return (
          <view class="items-center gap-1">
            <Ending />
            <Segmented
              label={t("barometer-view")}
              current={() => settings().flat}
              options={[
                [false, t("barometer-view-grouped")],
                [true, t("barometer-view-flat")],
              ]}
              icons={(flat) => (flat ? "list" : "list-tree")}
              choose={(flat) => change({ flat })}
            />
            <ToolbarButton icon="settings" label={t("barometer-preferences")} onClick={openPreferences} />
          </view>
        );
      }}
      sidebar={
        <Sidebar label={t("barometer-search")} value={query} onChange={search} onSubmit={() => open(TASKS)}>
          <SidebarItem
            icon="layout-grid"
            label={t("barometer-apps-title")}
            selected={() => page() === TASKS}
            onClick={() => open(TASKS)}
          />
          <view class="h-3" />
          {() =>
            resources().map((resource) => (
              <SidebarItem
                icon={resource.icon}
                label={resource.title}
                detail={() => (latest() ? resource.summary(latest()!) : "")}
                trailing={<Spark {...resource} />}
                selected={() => page() === resource.id}
                onClick={() => open(resource.id)}
              />
            ))
          }
        </Sidebar>
      }
    >
      <view class="grow min-h-0">
        <PageTransition location={page} view={page}>
          {() => {
            const shown = resource();
            if (!shown) return <Table />;
            if (!measured()) return <Loading label={shown.title} />;
            return (
              <Scroll fill>
                <PageBody>{shown.page()}</PageBody>
              </Scroll>
            );
          }}
        </PageTransition>
      </view>
    </Shell>
  );
}

export function Main() {
  return <view class="size-full">{() => ready() && <Window />}</view>;
}
