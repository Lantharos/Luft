import { copyText } from "@lantharos/adler";
import { Button, Empty, t } from "@lantharos/kontur";
import type { Tool } from "../../commands.ts";
import { Line } from "../dashboard.tsx";

function facts({ address, short, part, project_name: project }: Tool) {
  const about = t("developer-tools-facts", { address, short: t(`developer-tools-short-${short}`) });
  if (!project) return about;
  return (part ? t("developer-tools-part", { project, part }) : project) + " · " + about;
}

export function Tools({ tools }: { tools: Tool[] }) {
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
