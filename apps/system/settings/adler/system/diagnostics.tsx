import { createSignal, feed } from "@lantharos/adler";
import { bytes, Button, Dialog, Scroll, TextField, t, formats } from "@luft/porcelain";
import { actionCard } from "../visual/choices";
import { heading } from "../controls";
import { info, jump, navigation } from "../sections/shared";
import { close, confirm, openDialog, perform, task } from "./action";

import type { About, OtherSystem } from "../../src/lib/bindings";

export function versionName(version: string) {
  const [release, number] = version.split("-nightly.");
  return number ? t("settings-version-nightly", { release: release!, number }) : version;
}

export function systemName(data: About) {
  return data.version
    ? t("settings-about-version", { system: data.system, version: versionName(data.version) })
    : data.system;
}

interface Problem {
  time: number;
  restart: string;
  graphics: string[];
  evidence: string[];
  suggestions: { step: string; detail: string; action: string | null }[];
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

export const about = feed<About | { error: string }>("settings.about");
const problems = feed<Problem[]>("settings.problems");
const time = (seconds: number) => new Date(seconds * 1000).toLocaleString(formats);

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
        <TextField
          label={t("settings-about-device-name")}
          autoFocus
          selectAll
          value={value}
          onChange={set}
          onSubmit={submit}
        />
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
                    confirm("settings-about-problem-firmware", "settings-restart-description", "settings-updates-restart", {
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
              {data.level === data.highest && (
                <view class="text-sm text-muted">{t("settings-security-hardware-highest")}</view>
              )}
              {entries("settings-security-hardware-next", data.missing)}
              {entries("settings-security-hardware-inactive", data.runtime)}
            </view>
          </Scroll>
        </view>
      ) : (
        <view>{t("settings-protection-unavailable")}</view>
      )}
    </Dialog>
  ));
}

function otherSystems(items: OtherSystem[]) {
  openDialog(() => {
    const [measured, setMeasured] = createSignal<number | undefined>(undefined);
    const job = task();
    if (items.some((item) => item.size === null)) job.run<number>({ action: "measureSystem" }, setMeasured);
    const describe = (item: OtherSystem) => {
      const value = item.size ?? measured();
      if (value === undefined) return t("settings-about-old-system-unmeasured");
      const id = item.kind === "old-system" || item.kind === "earlier-luft" ? item.kind : "other-system";
      return t("settings-about-" + id, { size: bytes(value) });
    };
    return (
      <Dialog title={t("settings-other-systems")} onClose={close}>
        {!items.length ? (
          <view class="text-sm text-muted">{t("settings-no-systems")}</view>
        ) : (
          <view class="flex-col min-h-0" style={{ height: Math.min(320, 80 * items.length) }}>
            <Scroll>
              <view class="flex-col">
                {items.map((item) => (
                  <view class="items-center gap-3 py-3">
                    <view class="grow min-w-0 flex-col gap-1">
                      <view class="font-medium">{item.name}</view>
                      <view class="text-sm text-muted">{() => describe(item)}</view>
                    </view>
                    <Button
                      label={t("settings-about-remove")}
                      onClick={() =>
                        perform("settings-about-manage-drives", { action: "removeSystem", id: item.id, token: null })
                      }
                    />
                  </view>
                ))}
              </view>
            </Scroll>
          </view>
        )}
        {job.message}
      </Dialog>
    );
  });
}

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
      {jump(t("settings-other-systems"), () => perform("settings-other-systems", { action: "otherSystems" }, otherSystems))}
      {() => {
        const data = about();
        return (
          data &&
          "system" in data && (
            <>
              {heading("settings-about-software")}
              <view class="items-center gap-3 py-2.5">
                <view class="grow text-[15px]">{t("settings-about-system")}</view>
                <view class="items-end flex-col gap-1">
                  <view class="text-sm">{systemName(data)}</view>
                  {!!data.built && (
                    <view class="text-[13px] text-muted">
                      {t("settings-about-built", {
                        date: new Date(data.built * 1000).toLocaleDateString(formats, { dateStyle: "long" }),
                      })}
                    </view>
                  )}
                </view>
              </view>
              {info("settings-about-desktop", "Kestrel")}
              {info("settings-about-kernel", data.kernel)}
              {info("settings-about-hostname", data.hostname)}
            </>
          )
        );
      }}
      {jump(t("settings-security-hardware"), () =>
        perform("settings-security-hardware", { action: "hardware" }, protection),
      )}
      {jump(t("settings-about-report"), () =>
        confirm("settings-about-report", "settings-about-report-description", "settings-protection-continue", {
          action: "report",
        }),
      )}
    </>
  );
}
