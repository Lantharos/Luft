import { copyText, open } from "@lantharos/adler";
import { Button, Segmented, formats, t } from "@lantharos/kontur";
import type { ChannelAccess, Platform, Project, Releases, ReleaseSummary } from "../types.ts";
import { channelName } from "../../store/channels.ts";
import { Heading, Line, Loaded, type DashboardPage } from "../dashboard.tsx";
import { DomainRecords } from "../publisher/domain.tsx";
import { Tools } from "../publisher/tools.tsx";
import { People } from "./people.tsx";
import { day } from "../../store/data.ts";
import { releaseDate, rolloutText } from "../release/release.tsx";
import { StatsPage, platformName } from "../stats/stats.tsx";

const tabs = ["overview", "releases", "stats", "channels", "people", "files"] as const;
export type ProjectTab = (typeof tabs)[number];

export function ProjectPage({
  project,
  page,
  visit,
}: {
  project: Project;
  page: DashboardPage;
  visit: (page: DashboardPage) => void;
}) {
  const { app, links, channels } = project;
  const id = app.id;
  const invited = channels.filter((channel) => channel.invite_only && !channel.ended_into);
  const options = tabs.filter((tab) => tab !== "people" || invited.length);
  const tab = page.tab === "people" && !invited.length ? "channels" : (page.tab ?? "overview");
  const select = (next: ProjectTab, channel?: string) =>
    visit({ id, title: app.name, view: "project", tab: next, channel });
  const channel = invited.find((c) => c.name === page.channel) ?? invited[0];
  function releases(list: Releases) {
    const latest = new Map<string, ReleaseSummary>();
    for (const release of list) {
      if (!latest.has(release.channel) && ["live", "rolling-out"].includes(release.status))
        latest.set(release.channel, release);
    }
    function show(release: ReleaseSummary) {
      const active = latest.get(release.channel) === release;
      const previous = active
        ? list.slice(list.indexOf(release) + 1).find((r) => r.channel === release.channel && r.status === "live")
            ?.version
        : undefined;
      visit({
        view: "release",
        id,
        title: release.version,
        item: release.id,
        latest: active,
        previous,
        channels: channels.filter((c) => !c.ended_into).map((c) => c.name),
      });
    }
    if (tab === "releases") {
      const filter = channels.find((entry) => entry.name === page.channel)?.name;
      const shown = filter ? list.filter((release) => release.channel === filter) : list;
      return (
        <>
          {channels.length > 1 && (
            <view class="flex-wrap gap-2">
              <Button
                label={t("developer-releases-every-channel")}
                primary={!filter}
                onClick={() => select("releases")}
              />
              {channels.map(({ name }) => (
                <Button label={channelName(name)} primary={filter === name} onClick={() => select("releases", name)} />
              ))}
            </view>
          )}
          {shown.length ? (
            <view class="flex-col rounded-group bg-raised p-1">
              {shown.map((release) => (
                <Line
                  title={release.version}
                  detail={t("developer-releases-facts", {
                    channel: channelName(release.channel),
                    date: day(release.created_at),
                    promoted: release.promoted_from ? "yes" : "no",
                  })}
                  onClick={() => show(release)}
                >
                  <view class="text-body text-muted">{t("developer-status-" + release.status)}</view>
                </Line>
              ))}
            </view>
          ) : (
            <view class="text-body text-muted">{t("developer-releases-empty")}</view>
          )}
        </>
      );
    }
    return (
      <>
        {tab === "overview" && list[0] && (
          <view class="flex-col gap-2">
            <Heading title={t("developer-overview-latest")} />
            <view class="flex-col bg-raised rounded-group p-1">
              <Line
                title={t("developer-overview-latest-on", {
                  version: list[0].version,
                  channel: channelName(list[0].channel),
                })}
                detail={releaseDate(list[0])}
                onClick={() => show(list[0]!)}
              >
                <view class="text-body text-muted">{t("developer-status-" + list[0].status)}</view>
              </Line>
            </view>
          </view>
        )}
        {!!channels.length && (
          <view class="flex-col gap-2">
            {tab === "overview" && <Heading title={t("developer-overview-each-channel")} />}
            <view class="flex-col bg-raised rounded-group p-1">
              {channels.map((c) => {
                const live = latest.get(c.name);
                const detail =
                  tab === "channels"
                    ? t("developer-channels-facts", {
                        gradual: c.gradual ? "yes" : "no",
                        keep: c.keep ?? 0,
                        ended: c.ended_into ? "yes" : "no",
                        endedInto: c.ended_into ? channelName(c.ended_into) : "",
                      })
                    : undefined;
                return (
                  <Line
                    title={channelName(c.name)}
                    detail={[c.invite_only && t("developer-invite-only"), detail].filter(Boolean).join(" · ")}
                    onClick={live ? () => show(live) : undefined}
                  >
                    <view class="text-body text-muted">
                      {c.ended_into
                        ? t("developer-overview-channel-ended", { channel: channelName(c.ended_into) })
                        : live
                          ? t("developer-overview-channel-live", { version: live.version, rollout: rolloutText(live) })
                          : t("developer-nothing-yet")}
                    </view>
                  </Line>
                );
              })}
            </view>
          </view>
        )}
      </>
    );
  }
  function body() {
    if (tab === "stats") return <StatsPage id={id} downloads={app.format === "files"} />;
    if (tab === "people" && channel)
      return (
        <>
          {invited.length === 1 ? (
            <Heading title={channelName(channel.name)} />
          ) : (
            <view class="flex-wrap gap-2">
              {invited.map((c) => (
                <Button label={channelName(c.name)} primary={c === channel} onClick={() => select("people", c.name)} />
              ))}
            </view>
          )}
          <Loaded
            page={{ view: "people", id, channel: channel.name }}
            render={(data) => <People id={id} people={data as ChannelAccess} />}
          />
        </>
      );
    if (tab === "files") return <Files project={project} />;
    return (
      <>
        <Loaded page={{ view: "releases", id }} render={(data) => releases(data as Releases)} />
        {tab === "overview" && (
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
                <view class="text-body">{t("developer-overview-" + app.visibility)}</view>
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
        )}
      </>
    );
  }
  return (
    <view class="flex-col gap-3">
      <view>
        <Segmented
          label={t("developer-tabs-label")}
          options={options.map((key) => [key, t("developer-tab-" + key)] as const)}
          value={() => tab}
          onChange={(key) => select(key)}
        />
      </view>
      {body()}
    </view>
  );
}

function Files({ project }: { project: Project }) {
  const { app, links, tools } = project;
  const parts = Object.entries(app.parts);
  const list = new Intl.ListFormat(formats());
  const systems = (platforms: Platform[]) => list.format([...new Set(platforms.map(platformName))]);
  const downloads = [
    { title: t("developer-files-newest"), url: links.latest },
    { title: t("developer-files-json"), url: links.json },
    ...links.feeds.map(({ part, url }) => ({
      title: part ? t("developer-files-feed-part", { part }) : t("developer-files-feed"),
      url,
    })),
  ];
  return (
    <>
      {!!tools.length && (
        <>
          <Heading title={t("developer-page-tools")} />
          <Tools tools={tools} />
        </>
      )}
      {!!parts.length && (
        <>
          <Heading title={t("developer-files-parts")} />
          <view class="flex-col bg-raised rounded-group p-1">
            {parts.map(([title, part]) => (
              <Line
                title={title}
                detail={t("developer-files-part", { files: list.format(part.files), systems: systems(part.platforms) })}
              >
                {part.tool && <view class="text-body">{t("developer-files-installs", { tool: part.tool })}</view>}
              </Line>
            ))}
          </view>
        </>
      )}
      {!!app.platforms?.length && (
        <>
          <Heading title={t("developer-files-systems")} />
          <view class="flex-col bg-raised rounded-group p-1">
            <Line title={systems(app.platforms)} />
          </view>
        </>
      )}
      <Heading title={t("developer-files-links")} />
      <view class="flex-col bg-raised rounded-group p-1">
        {downloads.map(({ title, url }) => (
          <Line title={title} detail={url}>
            <Button label={t("developer-copy-link")} onClick={() => copyText(url)} />
          </Line>
        ))}
      </view>
      {app.domain && (
        <>
          <Heading title={t("developer-page-domain")} />
          <view class="flex-col bg-raised rounded-group p-1">
            <DomainRecords domain={app.domain} query={{ view: "checkProject", id: app.id }} />
          </view>
        </>
      )}
    </>
  );
}
