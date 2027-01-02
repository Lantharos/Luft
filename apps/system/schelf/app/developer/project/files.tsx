import { copyText } from "@lantharos/adler";
import { Button, formats, t } from "@lantharos/kontur";
import { checkProjectDomain, type Platform, type Project } from "../../commands.ts";
import { Heading, Line } from "../dashboard.tsx";
import { DomainRecords } from "../publisher/domain.tsx";
import { Tools } from "../publisher/tools.tsx";
import { platformName } from "../stats/stats.tsx";

/** What a project’s releases are made of, and where they’re downloaded from. */
export function Files({ project }: { project: Project }) {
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
            <DomainRecords domain={app.domain} check={() => checkProjectDomain(app.id)} />
          </view>
        </>
      )}
    </>
  );
}
