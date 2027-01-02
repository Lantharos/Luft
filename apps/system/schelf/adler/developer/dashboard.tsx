import { type Child, tw } from "@lantharos/adler";
import { Button, Icon, Spinner, t } from "@lantharos/kontur";
import type {
  DashboardPublisher,
  Members,
  Namespaces,
  Project,
  PublisherDomain,
  PublisherTools,
  VerificationState,
} from "./types.ts";
import { resource, type Query } from "./resources.ts";
import { ProjectPage, type ProjectTab } from "./project/project.tsx";
import { Domain } from "./publisher/domain.tsx";
import { Team } from "./publisher/team.tsx";
import { Tools } from "./publisher/tools.tsx";
import { NamespaceList, Verification } from "./publisher/verification.tsx";
import { ReleasePage, type ReleaseDetails } from "./release/release.tsx";

export interface DashboardPage extends Query {
  title: string;
  publisher?: DashboardPublisher;
  channels?: string[];
  previous?: string;
  latest?: boolean;
  tab?: ProjectTab;
}
export function Heading({ title }: { title: string }) {
  return <view class="text-label font-semibold mt-3">{title}</view>;
}
export function Line({
  title,
  detail,
  leading,
  onClick,
  children,
}: {
  title: string;
  detail?: string;
  leading?: Child;
  onClick?: () => void;
  children?: Child;
}) {
  return (
    <view
      class="px-3 py-2.5 gap-3 rounded-row items-center"
      style={onClick ? tw("hover:bg-hover") : undefined}
      accessibility={onClick ? { role: "button", label: title } : undefined}
      onClick={onClick}
    >
      {leading}
      <view class="flex-col grow min-w-0 gap-1">
        <view class="font-medium truncate">{title}</view>
        {detail && <view class="text-body text-muted">{detail}</view>}
      </view>
      {children}
      {onClick && <Icon name="go-next" size={16} />}
    </view>
  );
}
export function Dashboard({ page, visit }: { page: DashboardPage; visit: (page: DashboardPage) => void }) {
  return (
    <view class="flex-col gap-2 pt-3">
      <Loaded page={page} render={(data) => render(page, data, visit)} />
    </view>
  );
}
export function Loaded({ page, render }: { page: Query; render: (data: unknown) => Child }) {
  const { content, problem, loading, refresh } = resource(page);
  return (
    <>
      {() =>
        problem() && (
          <view class="gap-3 items-center">
            <view class="text-body text-muted grow min-w-0">
              {content() ? t("developer-offline-cached") : problem()}
            </view>
            <Button label={t("developer-try-again")} onClick={refresh} busy={loading} />
          </view>
        )
      }
      {() => {
        const response = content();
        if (response) return render(response.data);
        return () =>
          loading() && (
            <view class="justify-center pt-10">
              <Spinner />
            </view>
          );
      }}
    </>
  );
}
function render(page: DashboardPage, data: unknown, visit: (page: DashboardPage) => void) {
  const id = page.id!;
  const empty = <view class="text-muted px-3 py-4">{t("developer-nothing-yet")}</view>;
  if (Array.isArray(data) && !data.length && page.view !== "tools") return empty;
  switch (page.view) {
    case "project":
      return <ProjectPage project={data as Project} page={page} visit={visit} />;
    case "release":
      return <ReleasePage page={page} release={data as ReleaseDetails} />;
    case "tools":
      return <Tools tools={data as PublisherTools} />;
    case "namespaces":
      return <NamespaceList namespaces={data as Namespaces} />;
    case "verification":
      return (
        <Verification
          state={data as VerificationState}
          publisher={page.publisher!}
          openNamespaces={() => visit({ id, view: "namespaces", title: t("developer-verification-namespaces") })}
        />
      );
    case "domain":
      return <Domain domain={data as PublisherDomain} id={id} manage={page.publisher!.role !== "developer"} />;
    case "members":
      return <Team team={data as Members} publisher={page.publisher!} />;
  }
}
