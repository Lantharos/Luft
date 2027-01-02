import { open } from "@lantharos/adler";
import { Button, bytes, percentPoints, t } from "@lantharos/kontur";
import type { Release, ReleaseSummary } from "../types.ts";
import { channelName } from "../../store/channels.ts";
import { platformName } from "../stats/stats.tsx";
import { day } from "../../store/data.ts";
import { Checks } from "./checks.tsx";
import { change } from "../change.tsx";
import { Formatted, type Block } from "../../product/formatted.tsx";
import { Line, Heading, type DashboardPage } from "../dashboard.tsx";

export type ReleaseDetails = Omit<Release, "notes"> & { notes: Block[] };

export function releaseDate(release: ReleaseSummary, withApproval = false) {
  const date = day(release.created_at);
  if (withApproval && release.approved_by) {
    const approved = release.approved_at && day(release.approved_at);
    return approved && approved !== date
      ? t("store-release-approved-later", { date, by: release.approved_by, approved })
      : t("developer-release-published-approved", { date, by: release.approved_by });
  }
  return t(
    release.approved_at || release.status === "live" || release.status === "rolling-out"
      ? "developer-overview-published"
      : "store-release-submitted",
    { date },
  );
}

export function rolloutText(release: ReleaseSummary) {
  if (release.status === "live") return t("developer-rollout-everyone");
  return t(release.rollout_paused ? "developer-rollout-paused" : "developer-rollout-share", {
    percent: percentPoints(release.rollout_percent),
  });
}

export function ReleasePage({ page, release }: { page: DashboardPage; release: ReleaseDetails }) {
  const id = page.id!;
  const item = release.id;
  const { version, channel, status } = release;
  const paused = release.rollout_paused;
  const action = t(paused ? "developer-rollout-resume" : "developer-rollout-pause");
  const shipped = status === "live" || status === "rolling-out";
  return (
    <>
      <view class="flex-col bg-raised rounded-group p-1">
        <Line title={t("developer-status-" + status)} detail={release.next ?? undefined} />
        <Line
          title={t("developer-release-on", { channel: channelName(channel) })}
          detail={releaseDate(release, true)}
        />
        <Line
          title={t(release.origin === "oidc" ? "developer-release-built" : "developer-release-by-hand")}
          detail={release.commit ? t("developer-release-commit", { commit: release.commit.slice(0, 7) }) : undefined}
        >
          {release.run_url?.startsWith("https://") && (
            <Button label={t("developer-release-see-build")} onClick={() => open(release.run_url!)} />
          )}
        </Line>
        {release.timeline.map(
          (event) =>
            event.kind === "review" && (
              <Line
                title={
                  event.decision
                    ? t("developer-release-reviewed", { decision: event.decision.replace(/-/g, " ") })
                    : t("developer-release-waiting")
                }
                detail={event.reason ?? undefined}
              />
            ),
        )}
        {release.shell?.requestable && (
          <Line title={t("developer-release-inside-luft")}>
            <Button
              label={t("developer-release-ask")}
              onClick={() =>
                change({
                  title: t("developer-release-inside-luft-approval", { version }),
                  label: t("developer-release-ask"),
                  submit: () => ({ view: "ask", action: { type: "release.inside-luft", app: id, release: item } }),
                })
              }
            />
          </Line>
        )}
      </view>
      {shipped && (
        <>
          <Heading title={t("developer-release-rollout")} />
          <view class="flex-col p-4 gap-3 rounded-group bg-raised">
            <view class="text-body font-medium">{rolloutText(release)}</view>
            <view
              class="h-1.5 rounded-full bg-line"
              accessibility={{ role: "label", label: t("developer-rollout-progress") }}
            >
              <view class="h-full rounded-full bg-accent" style={{ width: `${release.rollout_percent}%` }} />
            </view>
            {page.latest && status === "rolling-out" && (
              <view class="gap-2 flex-wrap">
                <Button
                  label={action}
                  onClick={() =>
                    change({
                      title: t("store-rollout-confirm", { action, version }),
                      label: action,
                      submit: () => ({ view: "rollout", id, item, change: { action: paused ? "resume" : "pause" } }),
                    })
                  }
                />
                <Button
                  label={t("developer-rollout-set")}
                  onClick={() =>
                    change({
                      title: t("developer-rollout-dialog-title"),
                      detail: t("developer-rollout-dialog-description"),
                      field: t("developer-rollout-percentage"),
                      valid: (value) => /^[1-9][0-9]?$/.test(value),
                      label: t("ui-dialog-done"),
                      submit: (value) => ({
                        view: "rollout",
                        id,
                        item,
                        change: { action: "set", percent: Number(value) },
                      }),
                    })
                  }
                />
                <Button
                  label={t("developer-rollout-everyone-button")}
                  onClick={() =>
                    change({
                      title: t("developer-rollout-everyone-title", { version }),
                      detail: t("developer-rollout-everyone-description"),
                      label: t("developer-rollout-everyone-button"),
                      submit: () => ({ view: "rollout", id, item, change: { action: "all" } }),
                    })
                  }
                />
              </view>
            )}
          </view>
        </>
      )}
      {page.previous && (
        <Line title={t("developer-rollout-roll-back-to", { version: page.previous })}>
          <Button
            label={t("developer-rollout-roll-back")}
            onClick={() =>
              change({
                title: t("developer-rollout-roll-back-to", { version: page.previous! }),
                detail: t("developer-rollout-stops", { version }),
                label: t("developer-rollout-roll-back"),
                submit: () => ({ view: "ask", action: { type: "release.rollback", app: id, release: item } }),
              })
            }
          />
        </Line>
      )}
      {shipped && (
        <view class="gap-2 flex-wrap">
          {page.channels
            ?.filter((other) => other !== channel)
            .map((channel) => {
              const label = t("store-promote", { channel: channelName(channel) });
              return (
                <Button
                  label={label}
                  onClick={() =>
                    change({
                      title: t("store-rollout-confirm", { action: label, version }),
                      label,
                      submit: () => ({ view: "promote", id, item, channel }),
                    })
                  }
                />
              );
            })}
        </view>
      )}
      {!!release.notes.length && (
        <>
          <Heading title={t("developer-release-notes")} />
          <view class="flex-col p-4 rounded-group bg-raised">
            <Formatted blocks={release.notes} />
          </view>
        </>
      )}
      <Checks release={release} />
      {!!release.artifacts.length && (
        <>
          <Heading title={t("developer-release-files")} />
          <view class="flex-col rounded-group bg-raised p-1">
            {release.artifacts.map((file) => (
              <Line
                title={file.name}
                detail={t(file.part ? "developer-release-file-part" : "developer-release-file", {
                  part: file.part ?? "",
                  platform: platformName(file.platform),
                  size: bytes(file.size),
                })}
              />
            ))}
          </view>
        </>
      )}
    </>
  );
}
