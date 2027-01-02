import { createEffect, untrack, createMemo, type Child, onKey, type Accessor } from "@lantharos/adler";
import {
  Button,
  HistoryButtons,
  Icon,
  ToolbarButton,
  PageBody,
  PageTitle,
  Scroll,
  Shell,
  SidebarItem,
  Spinner,
  colors,
  dialogOpen,
  sidebarOpen,
  t,
  textFocused,
  type IconName,
} from "@lantharos/kontur";
import type { DashboardApp, DashboardPublisher, Projects } from "./types.ts";
import { path } from "../store/media/pictures.ts";
import { SidebarProgress } from "../management/activity.tsx";
import { Dashboard, type DashboardPage } from "./dashboard.tsx";
import { SidebarApprovals } from "./approval.tsx";
import { reload, resource } from "./resources.ts";
import type { DeveloperSession } from "./session.ts";

const sections: Record<"tools" | "members" | "verification" | "domain", IconName> = {
  tools: "square-terminal",
  members: "users-round",
  verification: "shield-check",
  domain: "globe",
};

function projectPage(app: DashboardApp): DashboardPage {
  return { id: app.id, title: app.name, view: "project", tab: "overview" };
}

function publisherPage(publisher: DashboardPublisher, view: keyof typeof sections): DashboardPage {
  return { id: publisher.id, title: t("developer-page-" + view), view };
}

function projectIcon(app: DashboardApp) {
  return app.kind === "extension" ? "puzzle" : app.format === "files" ? "package" : "app-window";
}

function Mark({ url, icon, size }: { url: string; icon: IconName; size: number }) {
  const src = path(url);
  return () =>
    src() ? (
      <image class="rounded-small" src={src} fit="contain" style={{ width: size, height: size }} />
    ) : (
      <Icon name={icon} size={size} />
    );
}

function Navigation({
  session,
  publisher,
  projects,
  page,
}: {
  session: DeveloperSession;
  publisher: DashboardPublisher;
  projects: Accessor<Projects | undefined>;
  page: Accessor<DashboardPage | undefined>;
}) {
  const icon = publisher.kind === "person" ? "user-round" : "building-2";
  return (
    <>
      <SidebarItem
        label={publisher.name}
        icon={icon}
        leading={publisher.logo ? <Mark url={publisher.logo} icon={icon} size={23} /> : undefined}
        trailing={<Icon name="go-next" size={15} color={colors.muted} />}
        onClick={session.account}
      />
      <Scroll fill>
        <view class="flex-col pt-3">
          {() =>
            projects()?.map((app) => (
              <SidebarItem
                label={app.name}
                icon={projectIcon(app)}
                leading={app.icon ? <Mark url={app.icon} icon={projectIcon(app)} size={20} /> : undefined}
                selected={() => page()?.id === app.id}
                onClick={() => session.visit(projectPage(app))}
              />
            ))
          }
          {Object.entries(sections).map(([view, icon]) => {
            if (view === "members" && publisher.kind !== "organisation") return null;
            const target = publisherPage(publisher, view as keyof typeof sections);
            return (
              <SidebarItem
                icon={icon}
                label={target.title}
                groupStart={view === "tools"}
                selected={() => page()?.view === view || (view === "verification" && page()?.view === "namespaces")}
                onClick={() => session.visit(target)}
              />
            );
          })}
        </view>
      </Scroll>
      <SidebarApprovals />
      <SidebarProgress />
      <SidebarItem icon="store" label={t("developer-back-to-store")} onClick={session.leave} />
    </>
  );
}

export function Developer({
  session,
  publisher,
  overlay,
}: {
  session: DeveloperSession;
  publisher: DashboardPublisher;
  overlay: Child;
}) {
  const list = resource({ view: "projects", id: publisher.id });
  const projects = createMemo(() => list.content()?.data as Projects | undefined);
  const page = createMemo(() => {
    const current = session.page();
    const apps = projects();
    if (current && (current.id === publisher.id || apps?.some((app) => app.id === current.id))) return current;
    if (!apps) return;
    return apps.length
      ? projectPage(apps[0]!)
      : publisherPage(publisher, publisher.kind === "organisation" ? "members" : "tools");
  });
  createEffect(() => {
    const initial = page();
    if (initial && !session.page()) untrack(() => session.visit(initial));
  });
  onKey((key) => {
    if (dialogOpen() || sidebarOpen() || textFocused()) return;
    if (key.key === "Escape") session.back();
  });
  return (
    <Shell
      sidebar={<Navigation session={session} publisher={publisher} page={page} projects={projects} />}
      leading={
        <HistoryButtons
          back={session.back}
          forward={session.forward}
          canBack={session.canBack}
          canForward={session.canForward}
          backLabel={t("ui-dialog-back")}
          forwardLabel={t("title-forward")}
        />
      }
      title={<PageTitle text={() => page()?.title ?? t("store-projects")} />}
      actions={
        <ToolbarButton icon="view-refresh" label={t("store-refresh-developer")} onClick={() => reload((n) => n + 1)} />
      }
      overlay={overlay}
    >
      {() => {
        const active = page();
        return (
          <Scroll transition="section">
            <PageBody>
              {() =>
                list.problem() && (
                  <view class="items-center gap-3">
                    <view class="text-body text-muted grow min-w-0">
                      {projects() ? t("developer-offline-cached") : list.problem()}
                    </view>
                    <Button label={t("developer-try-again")} onClick={list.refresh} busy={list.loading} />
                  </view>
                )
              }
              {active ? (
                <Dashboard page={{ ...active, publisher }} visit={session.visit} />
              ) : (
                () =>
                  list.loading() && (
                    <view class="justify-center pt-10">
                      <Spinner />
                    </view>
                  )
              )}
            </PageBody>
          </Scroll>
        );
      }}
    </Shell>
  );
}
