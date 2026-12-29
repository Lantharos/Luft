import { createSignal, feed } from "@lantharos/adler";
import { Button, Dialog, Scroll, TextField, t } from "@luft/porcelain";
import { actionCard } from "../visual/choices";
import { heading } from "../controls";
import { info, jump, navigation } from "../sections/shared";
import { close, confirm, openDialog, perform, task } from "./action";

interface About {
  deviceName: string;
  hostname: string;
  system: string;
  kernel: string;
  version: string | null;
  built: number | null;
  graphics: string[];
  storage: { manageable: boolean } | null;
}
interface Problem {
  time: number;
  restart: string;
  graphics: string[];
  evidence: string[];
  suggestions: { step: string; detail: string; action: string | null }[];
}
interface OtherSystem {
  id: string;
  name: string;
  size: number | null;
  kind: string;
}
interface Protection {
  name: string;
  fix: string;
}
interface Hardware {
  level: number;
  highest: number;
  missing: Protection[];
  runtime: Protection[];
}

export const about = feed<About>("settings.about");
const problems = feed<Problem[]>("settings.problems");
const time = (seconds: number) => new Date(seconds * 1000).toLocaleString();

export function rename(name: string) {
  openDialog(() => {
    const [value, set] = createSignal(name);
    const job = task();
    const invalid = () => !value().trim() || value().trim() === name;
    const submit = () => {
      if (!invalid()) job.run({ action: "rename", name: value().trim() });
    };
    return (
      <Dialog
        title={t("settings-about-rename-title")}
        onClose={job.finish}
        actions={<Button label={t("settings-about-rename")} primary busy={job.busy} disabled={invalid} onClick={submit} />}
      >
        <view class="text-sm text-muted">{t("settings-about-rename-description")}</view>
        <TextField label={t("settings-about-device-name")} autoFocus selectAll value={value} onChange={set} onSubmit={submit} />
        {job.message}
      </Dialog>
    );
  });
}

function incident(problem: Problem) {
  openDialog(() => (
    <Dialog width={550} title={t("settings-about-problem-gpu")} onClose={close}>
      <view class="flex-col h-[350px] min-h-0">
        <Scroll>
          <view class="flex-col gap-2">
            <view>{t("settings-about-problem-" + problem.restart, { when: time(problem.time) })}</view>
            {problem.graphics.length > 0 && info("settings-about-graphics", problem.graphics.join(", "))}
            {problem.suggestions.length > 0 && heading("settings-about-problem-help")}
            {problem.suggestions.map((item) => (
              <view class="flex-col gap-1">
                <view class="font-semibold">{item.step}</view>
                <view class="text-sm text-muted">{item.detail}</view>
                {item.action === "firmware-settings" &&
                  jump(t("settings-about-problem-firmware"), () =>
                    confirm("settings-about-problem-firmware", "settings-adler-restart-warning", "settings-updates-restart", {
                      action: "firmware",
                    }),
                  )}
              </view>
            ))}
            {problem.evidence.length > 0 && heading("settings-about-problem-what")}
            {problem.evidence.map((text) => (
              <view class="text-sm">{text}</view>
            ))}
            <view class="text-sm text-muted">{t("settings-about-problem-log")}</view>
          </view>
        </Scroll>
      </view>
    </Dialog>
  ));
}

function protection(data: Hardware | null) {
  const entries = (title: string, items: Protection[]) =>
    items.length > 0 && (
      <>
        {heading(title)}
        {items.map((item) => (
          <view class="flex-col gap-1 py-2">
            <view>{item.name}</view>
            <view class="text-sm text-muted">{t("settings-security-hardware-fix-" + item.fix, { count: 1 })}</view>
          </view>
        ))}
      </>
    );
  openDialog(() => (
    <Dialog width={480} title={t("settings-security-hardware")} onClose={close}>
      {data ? (
        <view class="flex-col h-[295px] min-h-0">
          <Scroll>
            <view class="flex-col">
              <view>
                {t("settings-security-hardware-description", {
                  summary: t("settings-security-hardware-level-" + data.level),
                  level: data.level,
                  highest: data.highest,
                })}
              </view>
              {data.level === data.highest && <view class="text-sm text-muted">{t("settings-security-hardware-highest")}</view>}
              {entries("settings-security-hardware-next", data.missing)}
              {entries("settings-security-hardware-inactive", data.runtime)}
            </view>
          </Scroll>
        </view>
      ) : (
        <view>{t("settings-adler-protection-unavailable")}</view>
      )}
    </Dialog>
  ));
}

function otherSystems(items: OtherSystem[]) {
  openDialog(() => (
    <Dialog title={t("settings-adler-other-systems")} onClose={close}>
      {!items.length ? (
        <view class="text-sm text-muted">{t("settings-adler-no-systems")}</view>
      ) : (
        <view class="flex-col min-h-0" style={{ height: Math.min(310, 56 * items.length) }}>
          <Scroll>
            <view class="flex-col">
              {items.map((item) =>
                navigation(
                  item.name,
                  "hard-drive",
                  () => perform("settings-about-manage-drives", { action: "removeSystem", id: item.id, token: null }),
                  item.size === null ? "" : size(item.size),
                ),
              )}
            </view>
          </Scroll>
        </view>
      )}
    </Dialog>
  ));
}

export const size = (bytes: number) => (bytes >= 1e9 ? (bytes / 1e9).toFixed(1) + " GB" : (bytes / 1e6).toFixed(1) + " MB");

export function manageDrives() {
  perform("settings-about-manage-drives", { action: "disks" });
}

export function RecentProblems() {
  return () => {
    const items = problems();
    const last = items?.[0];
    if (!last) return;
    const choose = () => {
      if (items.length === 1) return incident(last);
      openDialog(() => (
        <Dialog title={t("settings-about-problems")} onClose={close}>
          <view class="flex-col min-h-0" style={{ height: Math.min(320, 64 * items.length) }}>
            <Scroll>
              <view class="flex-col">
                {items.map((problem) =>
                  navigation(t("settings-about-problem-gpu"), "monitor-x", () => incident(problem), time(problem.time)),
                )}
              </view>
            </Scroll>
          </view>
        </Dialog>
      ));
    };
    return actionCard(
      "settings-about-problems",
      "monitor-x",
      choose,
      <>
        <view class="text-[22px] font-semibold tabular-nums">{items.length}</view>
        <view class="text-[13px] text-muted truncate">{time(last.time)}</view>
      </>,
    );
  };
}

export function Diagnostics() {
  return (
    <>
      {jump(t("settings-adler-other-systems"), () =>
        perform("settings-adler-other-systems", { action: "otherSystems" }, otherSystems),
      )}
      {() => {
        const data = about();
        return (
          data?.system && (
            <>
              {heading("settings-about-software")}
              {info(
                "settings-about-system",
                data.version ? t("settings-about-version", { system: data.system, version: data.version }) : data.system,
              )}
              {data.built && (
                <view class="text-sm text-muted">
                  {t("settings-about-built", { date: new Date(data.built * 1000).toLocaleDateString() })}
                </view>
              )}
              {info("settings-about-desktop", "Kestrel")}
              {info("settings-about-kernel", data.kernel)}
              {info("settings-about-hostname", data.hostname)}
            </>
          )
        );
      }}
      {jump(t("settings-security-hardware"), () => perform("settings-security-hardware", { action: "hardware" }, protection))}
      {jump(t("settings-about-report"), () =>
        confirm("settings-about-report", "settings-about-report-description", "settings-protection-continue", {
          action: "report",
        }),
      )}
    </>
  );
}
