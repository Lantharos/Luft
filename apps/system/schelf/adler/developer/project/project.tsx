import { open } from "@lantharos/adler";
import { Button, Segmented, formats, t } from "@lantharos/kontur";
import {
  people as readPeople,
  releases as readReleases,
  type Project,
  type ReleaseChannel,
  type ReleaseSummary,
} from "../../commands.ts";
import { channelName } from "../../store/channels.ts";
import { Heading, Line, Loaded, type DashboardPage, type ProjectPlace } from "../dashboard.tsx";
import { StatsPage } from "../stats/stats.tsx";
import { Files } from "./files.tsx";
import { People } from "./people.tsx";
import { Channels, Latest, newest, Releases } from "./releases.tsx";

const tabs = ["overview", "releases", "stats", "channels", "people", "files"] as const;
export type ProjectTab = (typeof tabs)[number];

interface ProjectPageProps {
  project: Project;
  page: ProjectPlace;
  visit: (page: DashboardPage) => void;
}

/** What a project is, and where its releases come from. */
function Overview({ project }: { project: Project }) {
  const { app, links } = project;
  return (
    <>
      <Heading title={t("developer-overview-project")} />
      <view class="flex-col bg-raised rounded-group p-1">
        <Line title={app.id} detail={[app.version, app.licence].filter(Boolean).join(" · ")}>
          {links.page.startsWith("https://") && (
            <Button label={t("app-visit")} onClick={() => open(links.page)} />
          )}
        </Line>
        <Line title={t("developer-overview-installs-week")}>
          <view class="text-body">{app.installs_7d.toLocaleString(formats())}</view>
        </Line>
        <Line title={t("developer-overview-visibility")}>
          <view class="text-body">{t(`developer-overview-${app.visibility}`)}</view>
        </Line>
        {app.repository && (
          <Line title={t("developer-overview-source")} detail={app.repository}>
            <Button
              label={t("developer-overview-visit")}
              onClick={() => open("https://github.com/" + app.repository)}
            />
          </Line>
        )}
        {project.trusted_publishers.map(({ repository, workflow, environment }) => (
          <Line
            title={t("developer-overview-publishes-from")}
            detail={
              environment
                ? t("developer-overview-workflow-environment", { repository, workflow, environment })
                : t("developer-overview-workflow", { repository, workflow })
            }
          />
        ))}
        {app.privacy && (
          <Line
            title={t("developer-overview-privacy")}
            detail={t("developer-overview-privacy-facts", {
              telemetry: app.privacy.telemetry,
              ads: app.privacy.ads ? "yes" : "no",
              ai: app.privacy.ai,
            })}
          />
        )}
      </view>
    </>
  );
}

interface InvitedProps {
  id: string;
  /** The channels that need an invitation. */
  channels: ReleaseChannel[];
  channel: ReleaseChannel;
  choose: (channel: string) => void;
}

/** Who was invited to a channel. */
function Invited({ id, channels, channel, choose }: InvitedProps) {
  const { name } = channel;
  return (
    <>
      {channels.length === 1 ? (
        <Heading title={channelName(name)} />
      ) : (
        <view class="flex-wrap gap-2">
          {channels.map((other) => (
            <Button
              label={channelName(other.name)}
              primary={other === channel}
              onClick={() => choose(other.name)}
            />
          ))}
        </view>
      )}
      <Loaded name={["people", id, name]} ask={() => readPeople(id, name)}>
        {(people) => <People id={id} people={people} />}
      </Loaded>
    </>
  );
}

export function ProjectPage({ project, page, visit }: ProjectPageProps) {
  const { app, channels } = project;
  const { id } = app;
  const invited = channels.filter((channel) => channel.invite_only && !channel.ended_into);
  const options = tabs.filter((tab) => tab !== "people" || invited.length);
  const tab = page.tab === "people" && !invited.length ? "channels" : page.tab;
  const select = (next: ProjectTab, channel?: string) =>
    visit({ id, title: app.name, view: "project", tab: next, channel });

  function released(list: ReleaseSummary[]) {
    const latest = newest(list);
    const show = (release: ReleaseSummary) => {
      const { id: item, version, channel } = release;
      const active = latest.get(channel) === release;
      const before = list
        .slice(list.indexOf(release) + 1)
        .find((other) => other.channel === channel && other.status === "live");
      visit({
        view: "release",
        id,
        title: version,
        release: item,
        latest: active,
        previous: active ? before?.version : undefined,
        channels: channels.filter((channel) => !channel.ended_into).map(({ name }) => name),
      });
    };
    const listed = { releases: list, channels, show };
    if (tab === "releases")
      return <Releases {...listed} chosen={page.channel} choose={(channel) => select("releases", channel)} />;
    const overview = tab === "overview";
    return (
      <>
        {overview && list[0] && <Latest release={list[0]} show={show} />}
        {!!channels.length && (
          <view class="flex-col gap-2">
            {overview && <Heading title={t("developer-overview-each-channel")} />}
            <Channels {...listed} detailed={!overview} />
          </view>
        )}
      </>
    );
  }

  function body() {
    if (tab === "stats") return <StatsPage id={id} downloads={app.format === "files"} />;
    if (tab === "files") return <Files project={project} />;
    if (tab === "people") {
      const channel = invited.find(({ name }) => name === page.channel) ?? invited[0]!;
      return (
        <Invited id={id} channels={invited} channel={channel} choose={(channel) => select("people", channel)} />
      );
    }
    return (
      <>
        <Loaded name={["releases", id]} ask={() => readReleases(id)}>
          {released}
        </Loaded>
        {tab === "overview" && <Overview project={project} />}
      </>
    );
  }
  return (
    <view class="flex-col gap-3">
      <view>
        <Segmented
          label={t("developer-tabs-label")}
          options={options.map((key) => [key, t(`developer-tab-${key}`)] as const)}
          value={() => tab}
          onChange={(key) => select(key)}
        />
      </view>
      {body()}
    </view>
  );
}
