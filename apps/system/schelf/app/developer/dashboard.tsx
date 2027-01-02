import { type Child, tw } from "@lantharos/adler";
import { Button, Icon, Spinner, t } from "@lantharos/kontur";
import {
  members,
  namespaces,
  project,
  publisherDomain,
  release,
  tools,
  verification,
  type Answer,
  type Publisher,
} from "../commands.ts";
import { createPage } from "./answers.ts";
import { ProjectPage, type ProjectTab } from "./project/project.tsx";
import { Domain } from "./publisher/domain.tsx";
import { Team } from "./publisher/team.tsx";
import { Tools } from "./publisher/tools.tsx";
import { NamespaceList, Verification } from "./publisher/verification.tsx";
import { ReleasePage } from "./release/release.tsx";

interface Place {
  /** What it’s called in the title bar. */
  title: string;
  /** The project or the publisher it’s about. */
  id: string;
}
export interface PublisherPage extends Place {
  view: "tools" | "members" | "verification" | "namespaces" | "domain";
}
export interface ProjectPlace extends Place {
  view: "project";
  tab: ProjectTab;
  channel?: string;
}
export interface ReleasePlace extends Place {
  view: "release";
  release: string;
  /** The channels it can be on. */
  channels: string[];
  /** Whether it’s the newest on its channel. */
  latest: boolean;
  /** The version before it that can come back. */
  previous?: string;
}
export type DashboardPage = PublisherPage | ProjectPlace | ReleasePlace;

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

interface LoadedProps<T> {
  name: string[];
  ask: () => Promise<Answer<T>>;
  children: (data: T) => Child;
}

/** What the store says for part of a page, as `createPage` has it. */
export function Loaded<T>({ name, ask, children }: LoadedProps<T>) {
  const { content, problem, loading, refresh } = createPage(name, ask);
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
        if (response) return children(response.data);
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

interface DashboardProps {
  page: DashboardPage;
  publisher: Publisher;
  visit: (page: DashboardPage) => void;
}

function View({ page, publisher, visit }: DashboardProps) {
  const { id, view } = page;
  const name = [view, id];
  switch (view) {
    case "project":
      return (
        <Loaded name={name} ask={() => project(id)}>
          {(project) => <ProjectPage project={project} page={page} visit={visit} />}
        </Loaded>
      );
    case "release":
      return (
        <Loaded name={[...name, page.release]} ask={() => release(id, page.release)}>
          {(release) => <ReleasePage page={page} release={release} />}
        </Loaded>
      );
    case "tools":
      return (
        <Loaded name={name} ask={() => tools(id)}>
          {(tools) => <Tools tools={tools} />}
        </Loaded>
      );
    case "namespaces":
      return (
        <Loaded name={name} ask={() => namespaces(id)}>
          {(namespaces) => <NamespaceList namespaces={namespaces} />}
        </Loaded>
      );
    case "verification":
      return (
        <Loaded name={name} ask={() => verification(id)}>
          {(state) => (
            <Verification
              state={state}
              publisher={publisher}
              openNamespaces={() => visit({ id, view: "namespaces", title: t("developer-verification-namespaces") })}
            />
          )}
        </Loaded>
      );
    case "domain":
      return (
        <Loaded name={name} ask={() => publisherDomain(id)}>
          {(domain) => <Domain domain={domain} id={id} manage={publisher.role !== "developer"} />}
        </Loaded>
      );
    case "members":
      return (
        <Loaded name={name} ask={() => members(id)}>
          {(team) => <Team team={team} publisher={publisher} />}
        </Loaded>
      );
  }
}

export const Dashboard = (props: DashboardProps) => (
  <view class="flex-col gap-2 pt-3">
    <View {...props} />
  </view>
);
