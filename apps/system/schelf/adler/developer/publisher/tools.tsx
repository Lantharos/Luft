import { copyText } from "@lantharos/adler";
import { Button, Empty, t } from "@lantharos/kontur";
import { Line } from "../dashboard.tsx";
import type { ProjectTool, PublisherTool } from "../types.ts";

function facts(tool: ProjectTool | PublisherTool) {
  const about = t("developer-tools-facts", {
    address: tool.address,
    short: t("developer-tools-short-" + tool.short),
  });
  if (!("project_name" in tool)) return about;
  const { project_name: project, part } = tool;
  return (part ? t("developer-tools-part", { project, part }) : project) + " · " + about;
}

export function Tools({ tools }: { tools: ProjectTool[] }) {
  if (!tools.length) return <Empty icon="square-terminal" title={t("developer-tools-empty")} />;
  return (
    <view class="flex-col bg-raised rounded-group p-1">
      {tools.map((tool) => (
        <Line title={tool.name} detail={facts(tool)}>
          <Button label={t("developer-tools-copy-install")} onClick={() => copyText(tool.install)} />
          <Button label={t("developer-tools-copy-schelf")} onClick={() => copyText(tool.add)} />
        </Line>
      ))}
    </view>
  );
}
