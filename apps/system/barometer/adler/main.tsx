import { createMemo, createSignal } from "@lantharos/adler";
import {
  PageBody,
  PageTitle,
  PageTransition,
  Scroll,
  Segmented,
  Shell,
  Sidebar,
  SidebarItem,
  t,
  ToolbarButton,
} from "@luft/kontur";
import { Table } from "./apps/table.tsx";
import { query, search } from "./apps/tree.ts";
import { devices, latest } from "./monitor/monitor.ts";
import { sample } from "./monitor/sample/index.ts";
import { change, settings } from "./monitor/settings.ts";
import { openPreferences } from "./preferences.tsx";
import { resourcesOf } from "./resources/index.ts";
import { FactsButton } from "./resources/parts/facts.tsx";
import { History } from "./resources/parts/history.tsx";
import type { Resource } from "./resources/resource.ts";

const APPS = "apps";
const [page, open] = createSignal(APPS);
const resources = createMemo(() => (devices() ? resourcesOf(devices()!, settings().showVirtual) : []));
const resource = createMemo(() => resources().find(({ id }) => id === page()));

function Spark({ title, history }: Resource) {
  return (
    <view class="shrink-0 rounded-small bg-raised overflow-hidden" style={{ width: 66, height: 32 }}>
      <History label={title} {...history} small />
    </view>
  );
}

export function Main() {
  sample();
  return (
    <Shell
      title={<PageTitle text={() => resource()?.title ?? t("barometer-apps-title")} />}
      actions={() => {
        const shown = resource();
        if (shown) return <FactsButton title={shown.title} facts={shown.facts} />;
        return (
          <view class="items-center gap-1">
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
            <ToolbarButton icon="sliders-horizontal" label={t("barometer-preferences")} onClick={openPreferences} />
          </view>
        );
      }}
      sidebar={
        <Sidebar label={t("barometer-search")} value={query} onChange={search} onSubmit={() => open(APPS)}>
          <SidebarItem
            icon="layout-grid"
            label={t("barometer-apps-title")}
            selected={() => page() === APPS}
            onClick={() => open(APPS)}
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
