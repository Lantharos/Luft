import { feed } from "@lantharos/adler/shell";
import { closeDialogs, Dialog, formats, Group, LinkRow, NavTile, Section, t, ValueRow } from "@lantharos/kontur";
import { tint } from "../../shared/tints";
import { confirm, step } from "./action";

interface Problem {
  time: number;
  restart: string;
  graphics: string[];
  evidence: string[];
  suggestions: { step: string; detail: string; action: string | null }[];
}

const problems = feed<Problem[]>("settings.problems");
const time = (seconds: number) => new Date(seconds * 1000).toLocaleString(formats());

const openFirmware = () =>
  confirm(
    {
      title: "settings-about-problem-firmware",
      detail: "settings-restart-description",
      action: "settings-updates-restart",
    },
    { action: "firmware" },
  );

function showProblem({ time: when, restart, graphics, evidence, suggestions }: Problem) {
  step(() => (
    <Dialog size="large" title={t("settings-about-problem-gpu")} onClose={closeDialogs}>
      <view class="text-body">{t("settings-about-problem-" + restart, { when: time(when) })}</view>
      {graphics.length > 0 && (
        <Group>
          <ValueRow label={t("settings-about-graphics")} value={graphics.join(", ")} />
        </Group>
      )}
      {suggestions.length > 0 && (
        <Section title={t("settings-about-problem-help")}>
          {suggestions.map(({ step: title, detail, action }) => (
            <view class="flex-col gap-1 px-4">
              <view class="text-body font-semibold">{title}</view>
              <view class="text-body text-muted">{detail}</view>
              {action === "firmware-settings" && (
                <Group>
                  <LinkRow label={t("settings-about-problem-firmware")} onClick={openFirmware} />
                </Group>
              )}
            </view>
          ))}
        </Section>
      )}
      {evidence.length > 0 && (
        <Section title={t("settings-about-problem-what")}>
          {evidence.map((text) => (
            <view class="px-4 text-body">{text}</view>
          ))}
        </Section>
      )}
      <view class="text-body text-muted">{t("settings-about-problem-log")}</view>
    </Dialog>
  ));
}

function showAll(items: Problem[]) {
  step(() => (
    <Dialog title={t("settings-about-problems")} onClose={closeDialogs}>
      <Group>
        {items.map((problem) => (
          <LinkRow
            icon="monitor-x"
            label={t("settings-about-problem-gpu")}
            detail={time(problem.time)}
            onClick={() => showProblem(problem)}
          />
        ))}
      </Group>
    </Dialog>
  ));
}

export function problemsTile() {
  const items = problems();
  const last = items?.[0];
  if (!last) return null;
  return (
    <NavTile
      icon="monitor-x"
      plate={tint("system")}
      label={t("settings-about-problems")}
      value={time(last.time)}
      onClick={() => (items.length === 1 ? showProblem(last) : showAll(items))}
    />
  );
}
